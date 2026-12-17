"""API REST DATACarbu : le seul point d'accès de l'interface aux données (elle ne se connecte jamais à la base).

Lecture seule, sauf trois routes POST qui relaient vers Mastra (interne). Les routes /v1 exigent une clé (en-tête X-API-Key) ; /sante est publique et ne révèle rien de sensible.
"""
import logging
import math
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Path, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from . import queries
from .auth import client_for
from .config import Settings
from .db import Database
from .rate_limit import SlidingWindowLimiter
from .mastra_client import MastraClient, MastraRejected, MastraUnavailable, quote_run_id

MAX_RADIUS_KM = 100
MAX_LIMIT = 50
MAX_HISTORY_DAYS = 90

log = logging.getLogger("datacarbu_api")


class Question(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=1000)]


class ReportRequest(BaseModel):
    """Le client du rapport est celui de la clé X-API-Key : on ne peut pas demander le rapport d'un autre."""
    model_config = ConfigDict(extra="forbid")
    code_departement: str = Field(pattern=r"^([0-9]{2}|2[AB]|97[1-6])$")
    carburant: Literal["Gazole", "SP95", "E85", "GPLc", "E10", "SP98"]
    semaine_du: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$", description="Premier jour de la semaine (AAAA-MM-JJ)")


class ReportDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    decision: Literal["valider", "modifier", "refuser"]
    relecteur: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    texte_modifie: Annotated[str, StringConstraints(max_length=10000)] | None = None
    note: Annotated[str, StringConstraints(max_length=1000)] | None = None


RUN_ID = Annotated[str, Path(pattern=r"^[A-Za-z0-9_-]{8,64}$")]


def create_app(settings: Settings, db: Database, mastra: MastraClient | None = None,
               limiter: SlidingWindowLimiter | None = None) -> FastAPI:
    app = FastAPI(title="DATACarbu API", version="0.1.0", docs_url="/docs", redoc_url=None)
    if settings.cors_origins:
        app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["GET", "POST"],
                           allow_headers=["X-API-Key", "Content-Type"])
    if mastra is None and settings.mastra_url and settings.mastra_token:
        mastra = MastraClient(settings.mastra_url, settings.mastra_token)

    def relay(path: str, payload: dict) -> dict:
        """Relaie vers Mastra. Sans Mastra configuré : 503. Le détail d'une panne reste dans les journaux."""
        if mastra is None:
            raise HTTPException(503, "Le service d'analyse n'est pas disponible.")
        try:
            return mastra.post(path, payload)
        except MastraRejected as exc:
            raise HTTPException(422 if exc.status == 400 else 404, exc.message)
        except MastraUnavailable as exc:
            log.error("Mastra %s : %s", path.split("/")[1], exc)
            raise HTTPException(502, "Le service d'analyse n'a pas pu répondre. Réessayez plus tard.")

    def require_key(request: Request) -> str:
        name = client_for(request.headers.get("X-API-Key"), settings.api_keys)
        if name is None:
            raise HTTPException(401, "Clé d'accès absente ou invalide (en-tête X-API-Key).")
        return name

    agent_limiter = limiter or SlidingWindowLimiter([(60, settings.agent_per_minute), (86400, settings.agent_per_day)])

    def agent_quota(client: str = Depends(require_key)) -> str:
        """Plafonne les questions à l'agent IA par client (chacune coûte des appels au fournisseur d'IA)."""
        wait = agent_limiter.hit(client)
        if wait is not None:
            raise HTTPException(429, f"Trop de questions à l'agent. Réessayez dans {wait} s.", headers={"Retry-After": str(wait)})
        return client

    def fuel_id(cur, name: str) -> tuple[int, str]:
        cur.execute(queries.FUEL_BY_NAME, {"name": name})
        row = cur.fetchone()
        if not row:
            raise HTTPException(404, f"Carburant inconnu : « {name} ». Voir /v1/carburants.")
        return row["carburant_id"], row["libelle"]

    @app.get("/sante", tags=["Suivi"])
    def sante():
        """Publique : la base répond-elle, et quand la dernière collecte a-t-elle eu lieu ?"""
        try:
            with db.cursor() as cur:
                cur.execute(queries.LAST_COLLECTION)
                last = cur.fetchone()
        except Exception:
            raise HTTPException(503, "Base de données indisponible.")
        return {"base": "ok", "derniere_collecte": last}

    @app.get("/v1/carburants", tags=["Référentiel"])
    def carburants(_: str = Depends(require_key)):
        with db.cursor() as cur:
            cur.execute(queries.FUELS)
            return cur.fetchall()

    @app.get("/v1/stations/proches", tags=["Stations"])
    def stations_proches(
        lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180),
        carburant: str = "gazole", rayon_km: float = Query(10, gt=0, le=MAX_RADIUS_KM),
        limite: int = Query(20, ge=1, le=MAX_LIMIT), _: str = Depends(require_key),
    ):
        """Stations les moins chères dans un rayon. Les ruptures en cours sont listées à part, jamais classées."""
        dlat = rayon_km / 111.0
        dlon = rayon_km / (111.0 * max(math.cos(math.radians(lat)), 0.01))
        with db.cursor() as cur:
            fid, label = fuel_id(cur, carburant)
            cur.execute(queries.NEARBY, {"lat": lat, "lon": lon, "fuel": fid, "radius": rayon_km,
                                         "lat_min": lat - dlat, "lat_max": lat + dlat,
                                         "lon_min": lon - dlon, "lon_max": lon + dlon})
            rows = cur.fetchall()
        ranked = sorted((r for r in rows if r["prix"] is not None and not r["en_rupture"]),
                        key=lambda r: (r["prix"], r["distance_km"]))[:limite]
        ruptures = [r for r in rows if r["en_rupture"]]
        for r in ranked + ruptures:
            r["distance_km"] = round(r["distance_km"], 2)
        return {"carburant": label, "rayon_km": rayon_km, "stations": ranked,
                "ruptures_en_cours": [{k: r[k] for k in ("station_id", "adresse", "commune", "distance_km")}
                                      for r in ruptures[:limite]]}

    @app.get("/v1/stations/{station_id}", tags=["Stations"])
    def station(station_id: int, _: str = Depends(require_key)):
        """Fiche d'une station : derniers prix par carburant (avec leur date), ruptures et horaires."""
        with db.cursor() as cur:
            cur.execute(queries.STATION, {"id": station_id})
            st = cur.fetchone()
            if not st:
                raise HTTPException(404, "Station inconnue.")
            cur.execute(queries.STATION_PRICES, {"id": station_id})
            prices = cur.fetchall()
            cur.execute(queries.STATION_HOURS, {"id": station_id})
            hours = _hours(cur.fetchall())
        return {**st, "prix": prices, "horaires": hours}

    @app.get("/v1/prix/historique", tags=["Prix"])
    def historique(carburant: str = "gazole", jours: int = Query(30, ge=2, le=MAX_HISTORY_DAYS),
                   _: str = Depends(require_key)):
        """Prix moyen par jour (avec le nombre de stations qui le fondent)."""
        with db.cursor() as cur:
            fid, label = fuel_id(cur, carburant)
            cur.execute(queries.HISTORY, {"fuel": fid, "days": jours})
            return {"carburant": label, "serie": cur.fetchall()}

    @app.get("/v1/previsions", tags=["Prix"])
    def previsions(carburant: str = "gazole", _: str = Depends(require_key)):
        """Dernière prévision à 7 jours, recalculée chaque jour. Estimation non officielle, avec intervalle à 80 %."""
        with db.cursor() as cur:
            fid, label = fuel_id(cur, carburant)
            cur.execute(queries.FORECAST, {"fuel": fid})
            rows = cur.fetchall()
        if not rows:
            raise HTTPException(404, f"Aucune prévision disponible pour {label} (données insuffisantes).")
        head = rows[0]
        return {"carburant": label, "calculee_le": head["date_calcul"], "tendance": head["tendance"],
                "confiance": head["confiance"], "jours_utilises": head["nb_jours_utilises"],
                "points": [{k: r[k] for k in ("date_cible", "prix_prevu", "prix_bas", "prix_haut")} for r in rows]}

    @app.post("/v1/agent/question", tags=["Analyse"])
    def question(body: Question, _: str = Depends(agent_quota)):
        """Pose une question à l'agent superviseur (réponse, outils appelés, coût)."""
        return relay("/agent/ask", {"question": body.question})

    @app.post("/v1/rapports", tags=["Analyse"])
    def lancer_rapport(body: ReportRequest, client: str = Depends(require_key)):
        """Lance le rapport hebdomadaire : renvoie un brouillon EN ATTENTE de validation (jamais envoyé au client)."""
        return relay("/workflows/weekly-client-report",
                     {"clientId": client, "codeDepartement": body.code_departement,
                      "carburant": body.carburant, "semaineDu": body.semaine_du})

    @app.post("/v1/rapports/{run_id}/decision", tags=["Analyse"])
    def decider_rapport(run_id: RUN_ID, body: ReportDecision, _: str = Depends(require_key)):
        """Valide, modifie ou refuse un brouillon en attente. « modifier » exige texte_modifie."""
        if body.decision == "modifier" and not (body.texte_modifie or "").strip():
            raise HTTPException(422, "texte_modifie est obligatoire pour la décision « modifier ».")
        payload = {"decision": body.decision, "relecteur": body.relecteur}
        if body.texte_modifie is not None:
            payload["texteModifie"] = body.texte_modifie
        if body.note is not None:
            payload["note"] = body.note
        return relay(f"/workflows/weekly-client-report/{quote_run_id(run_id)}/review", payload)

    return app


def _hours(rows: list[dict]) -> list[dict]:
    days: dict[int, dict] = {}
    for r in rows:
        d = days.setdefault(r["no_jour"], {"jour": r["nom_jour"], "ferme": r["ferme"], "creneaux": []})
        if r["num_creneau"] is not None and r["heure_ouverture"] and r["heure_fermeture"]:
            d["creneaux"].append({"ouverture": r["heure_ouverture"].strftime("%H:%M"),
                                  "fermeture": r["heure_fermeture"].strftime("%H:%M")})
    return list(days.values())


def build() -> FastAPI:
    """Fabrique pour uvicorn (--factory) : lit l'environnement et échoue clairement s'il manque un réglage."""
    settings = Settings.from_env()
    return create_app(settings, Database(settings.dsn))
