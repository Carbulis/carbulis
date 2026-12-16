"""API REST DATACarbu : le seul point d'accès de l'interface aux données (elle ne se connecte jamais à la base).

Lecture seule. Les routes /v1 exigent une clé (en-tête X-API-Key) ; /sante est publique et ne révèle rien de sensible.
"""
import math

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware

from . import queries
from .auth import client_for
from .config import Settings
from .db import Database

MAX_RADIUS_KM = 100
MAX_LIMIT = 50
MAX_HISTORY_DAYS = 90


def create_app(settings: Settings, db: Database) -> FastAPI:
    app = FastAPI(title="DATACarbu API", version="0.1.0", docs_url="/docs", redoc_url=None)
    if settings.cors_origins:
        app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["GET"],
                           allow_headers=["X-API-Key"])

    def require_key(request: Request) -> str:
        name = client_for(request.headers.get("X-API-Key"), settings.api_keys)
        if name is None:
            raise HTTPException(401, "Clé d'accès absente ou invalide (en-tête X-API-Key).")
        return name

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
