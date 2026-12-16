"""Recalcul quotidien de la prévision à 7 jours du prix moyen, par carburant.

Méthode (la même que le prototype du site, simple, explicable, non officielle) : régression linéaire
pondérée sur les 14 derniers jours fiables (poids 0,9 par jour d'ancienneté), tendance amortie (phi = 0,9),
intervalle à 80 % : +/- 1,28 * sigma * racine(h), sigma = écart-type des résidus.

Série : pour chaque jour, prix moyen des stations, chacune avec son dernier prix connu ce jour-là
(relevés des 14 jours précédents, anomalies exclues). Contrairement à une moyenne des seuls relevés du jour,
cette série ne souffre pas du biais « seules les stations qui changent de prix apparaissent ».
"""
import logging
import math
from dataclasses import dataclass, field
from datetime import date, timedelta

import psycopg2

from .config import Settings

log = logging.getLogger("datacarbu_collector")

SOURCE_CODE = "PREVISION_QUOTIDIENNE"
MIN_N_PER_DAY = 100      # un jour n'entre dans le calcul que s'il repose sur assez de stations
MIN_POINTS = 8           # en dessous, aucune prévision : mieux vaut rien qu'une estimation trompeuse
WINDOW_DAYS = 14
HISTORY_DAYS = 30
PHI = 0.9
Z80 = 1.28
HORIZON = 7


@dataclass(frozen=True)
class SeriesPoint:
    day: date
    value: float
    n: int


@dataclass(frozen=True)
class ForecastPoint:
    day: date
    value: float
    low: float
    high: float


@dataclass
class Forecast:
    ok: bool
    points: list[ForecastPoint] = field(default_factory=list)
    trend: str = "flat"                  # up | down | flat
    confidence: str = "low"              # high | medium | low
    used_points: int = 0
    reason: str | None = None


def forecast7(series: list[SeriesPoint], horizon: int = HORIZON) -> Forecast:
    pts = [p for p in sorted(series, key=lambda p: p.day) if p.n >= MIN_N_PER_DAY][-WINDOW_DAYS:]
    if len(pts) < MIN_POINTS:
        return Forecast(False, used_points=len(pts),
                        reason=f"{len(pts)} jour(s) fiable(s) sur {MIN_POINTS} requis")
    t0 = pts[0].day
    xs = [(p.day - t0).days for p in pts]
    ys = [p.value for p in pts]
    ws = [PHI ** (len(pts) - 1 - i) for i in range(len(pts))]
    sw = sum(ws)
    mx = sum(w * x for w, x in zip(ws, xs)) / sw
    my = sum(w * y for w, y in zip(ws, ys)) / sw
    sxx = sum(w * (x - mx) ** 2 for w, x in zip(ws, xs))
    sxy = sum(w * (x - mx) * (y - my) for w, x, y in zip(ws, xs, ys))
    slope = sxy / sxx if sxx > 0 else 0.0
    intercept = my - slope * mx
    resid = [y - (intercept + slope * x) for x, y in zip(xs, ys)]
    sigma = math.sqrt(sum(r * r for r in resid) / max(1, len(pts) - 2))
    level = intercept + slope * xs[-1]
    out: list[ForecastPoint] = []
    cum = 0.0
    for h in range(1, horizon + 1):
        cum += PHI ** h
        v = level + slope * cum
        band = Z80 * sigma * math.sqrt(h)
        out.append(ForecastPoint(pts[-1].day + timedelta(days=h), v, v - band, v + band))
    total = out[-1].value - level
    trend = "flat" if abs(total) < 0.01 else "up" if total > 0 else "down"
    rel = sigma / my if my else 1.0
    # « high » seulement avec une série complète (au moins 12 jours) et très stable.
    confidence = "high" if len(pts) >= 12 and rel < 0.01 else "medium" if len(pts) >= 9 and rel < 0.025 else "low"
    return Forecast(True, out, trend, confidence, len(pts))


SERIES_SQL = """
SELECT d.jour::date, avg(p.prix_euro_litre)::float8, count(*)
FROM generate_series(current_date - %(history)s, current_date, interval '1 day') AS d(jour)
CROSS JOIN LATERAL (
    SELECT DISTINCT ON (r.station_id) r.prix_euro_litre
    FROM releve_prix r
    WHERE r.carburant_id = %(fuel)s AND NOT r.est_anomalie
      AND r.date_publication <  d.jour + interval '1 day'
      AND r.date_publication >= d.jour - make_interval(days => %(window)s)
    ORDER BY r.station_id, r.date_publication DESC
) p
GROUP BY d.jour ORDER BY d.jour
"""


def load_series(cur, fuel_id: int) -> list[SeriesPoint]:
    cur.execute(SERIES_SQL, {"fuel": fuel_id, "history": HISTORY_DAYS, "window": WINDOW_DAYS})
    return [SeriesPoint(day, float(value), int(n)) for day, value, n in cur.fetchall() if value is not None]


def _store(cur, fuel_id: int, today: date, fc: Forecast, collect_id: int) -> int:
    for p in fc.points:
        cur.execute(
            """INSERT INTO prevision (carburant_id, date_calcul, date_cible, prix_prevu, prix_bas, prix_haut,
                                      tendance, confiance, nb_jours_utilises, id_collecte)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (carburant_id, date_calcul, date_cible) DO UPDATE SET
                 prix_prevu = EXCLUDED.prix_prevu, prix_bas = EXCLUDED.prix_bas, prix_haut = EXCLUDED.prix_haut,
                 tendance = EXCLUDED.tendance, confiance = EXCLUDED.confiance,
                 nb_jours_utilises = EXCLUDED.nb_jours_utilises, id_collecte = EXCLUDED.id_collecte""",
            (fuel_id, today, p.day, round(p.value, 3), round(max(p.low, 0.001), 3), round(p.high, 3),
             fc.trend, fc.confidence, fc.used_points, collect_id))
    return len(fc.points)


def run_forecast(settings: Settings, *, connect=psycopg2.connect, today: date | None = None) -> dict:
    """Une exécution = une prévision par carburant, avec une ligne dans le journal collecte_api.

    Le journal est écrit avant le calcul : si le processus est tué, la trace reste avec le statut `echec`.
    Statut : succes (tous les carburants), partiel (certains sans assez de données), echec (rien écrit).
    """
    today = today or date.today()
    conn = connect(settings.dsn, options="-c search_path=datacarbu")
    try:
        with conn.cursor() as cur:
            cur.execute("INSERT INTO collecte_api (source, statut) VALUES (%s, 'echec') RETURNING id_collecte",
                        (SOURCE_CODE,))
            collect_id = cur.fetchone()[0]
        conn.commit()
        received = inserted = skipped = 0
        skipped_labels: list[str] = []
        message = None
        status = "echec"
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT carburant_id, libelle FROM carburant ORDER BY carburant_id")
                fuels = cur.fetchall()
                for fuel_id, label in fuels:
                    series = load_series(cur, fuel_id)
                    received += len(series)
                    fc = forecast7(series)
                    if fc.ok:
                        inserted += _store(cur, fuel_id, today, fc, collect_id)
                    else:
                        skipped += 1
                        skipped_labels.append(f"{label} ({fc.reason})")
            conn.commit()
            if inserted == 0:
                message = "Aucune prévision écrite : " + "; ".join(skipped_labels) if skipped_labels else "Aucun carburant."
            else:
                status = "partiel" if skipped else "succes"
                message = ("Sans prévision : " + "; ".join(skipped_labels)) if skipped else None
        except Exception as exc:                  # le journal dit pourquoi, jamais de chaîne de connexion
            conn.rollback()
            message = f"Erreur pendant le calcul : {type(exc).__name__}"
            log.exception("forecast failed")
        with conn.cursor() as cur:
            cur.execute(
                """UPDATE collecte_api SET date_fin = clock_timestamp(), statut = %s, nb_lignes_recues = %s,
                          nb_lignes_inserees = %s, nb_lignes_ignorees = %s, message_erreur = %s
                   WHERE id_collecte = %s""",
                (status, max(received, inserted), inserted, 0, (message or None) and message[:1000], collect_id))
        conn.commit()
        return {"statut": status, "jours_lus": received, "lignes_ecrites": inserted,
                "carburants_sans_prevision": skipped, "message": message}
    finally:
        conn.close()
