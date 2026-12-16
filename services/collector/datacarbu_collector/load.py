"""Database side: fuel mapping and idempotent insertion of new readings."""
from dataclasses import dataclass

from psycopg2.extras import execute_values

from .config import FUEL_FIELDS
from .normalize import Reading

PAGE_SIZE = 5000
MAX_LISTED_STATIONS = 10


@dataclass
class LoadResult:
    inserted: int
    unknown_stations: list[int]      # stations of the answer that are not in the `station` table


def load_fuel_ids(cur) -> dict[str, int]:
    """API key -> carburant_id, matched on the fuel label (case-insensitive)."""
    cur.execute("SELECT carburant_id, libelle FROM carburant")
    by_label = {label.lower(): fuel_id for fuel_id, label in cur.fetchall()}
    return {key: by_label[label.lower()] for key, label in FUEL_FIELDS.items() if label.lower() in by_label}


def insert_new_readings(cur, readings: list[Reading], collect_id: int) -> LoadResult:
    """Insert a reading only if the station published it after the last one we know for this fuel.

    Re-running the same collection inserts nothing. Readings of stations missing from `station`
    are not inserted (we never invent a station) and are reported back.
    """
    cur.execute(
        """CREATE TEMP TABLE tmp_reading (
               station_id integer, fuel_id smallint, published_at timestamp,
               price numeric(5,3), is_anomaly boolean) ON COMMIT DROP"""
    )
    execute_values(
        cur,
        "INSERT INTO tmp_reading VALUES %s",
        [(r.station_id, r.fuel_id, r.published_at, r.price, r.is_anomaly) for r in readings],
        page_size=PAGE_SIZE,
    )
    cur.execute(
        """SELECT DISTINCT t.station_id FROM tmp_reading t
           LEFT JOIN station s ON s.station_id = t.station_id
           WHERE s.station_id IS NULL ORDER BY 1"""
    )
    unknown = [row[0] for row in cur.fetchall()]
    cur.execute(
        """INSERT INTO releve_prix (station_id, carburant_id, date_publication, prix_euro_litre, est_anomalie, id_collecte)
           SELECT t.station_id, t.fuel_id, t.published_at, t.price, t.is_anomaly, %s
           FROM (SELECT DISTINCT ON (station_id, fuel_id, published_at) *
                 FROM tmp_reading ORDER BY station_id, fuel_id, published_at) t
           JOIN station s ON s.station_id = t.station_id
           LEFT JOIN LATERAL (
               SELECT r.date_publication FROM releve_prix r
               WHERE r.station_id = t.station_id AND r.carburant_id = t.fuel_id
               ORDER BY r.date_publication DESC LIMIT 1) last ON TRUE
           WHERE last.date_publication IS NULL OR t.published_at > last.date_publication
           ON CONFLICT DO NOTHING""",
        (collect_id,),
    )
    return LoadResult(inserted=cur.rowcount, unknown_stations=unknown)
