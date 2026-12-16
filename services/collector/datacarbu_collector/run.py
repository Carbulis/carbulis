"""One collection run: fetch, normalize, load, and always leave a trace in `collecte_api`."""
import logging
from dataclasses import dataclass

import psycopg2

from .config import SOURCE_CODE, Settings
from .load import MAX_LISTED_STATIONS, insert_new_readings, load_fuel_ids
from .normalize import extract_readings
from .source import SourceError, fetch_stations

log = logging.getLogger("datacarbu_collector")

LOCK_KEY = "datacarbu_collect"          # advisory lock: two runs never overlap
MAX_MESSAGE = 1000
IN_PROGRESS = "Exécution en cours ou interrompue avant la fin."


@dataclass
class RunResult:
    status: str                          # succes | partiel | echec
    received: int = 0
    inserted: int = 0
    ignored: int = 0
    http_status: int | None = None
    message: str | None = None
    collect_id: int | None = None


def _finish(conn, collect_id: int, result: RunResult) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """UPDATE collecte_api SET date_fin = clock_timestamp(), code_http = %s, statut = %s,
                      nb_lignes_recues = %s, nb_lignes_inserees = %s, nb_lignes_ignorees = %s,
                      message_erreur = %s
               WHERE id_collecte = %s""",
            (result.http_status, result.status, result.received, result.inserted, result.ignored,
             (result.message or None) and result.message[:MAX_MESSAGE], collect_id),
        )
    conn.commit()


def _partial_message(invalid: int, unknown: list[int], unmapped: set) -> str | None:
    parts = []
    if invalid:
        parts.append(f"{invalid} valeur(s) inutilisable(s) (prix, date ou identifiant invalide)")
    if unknown:
        listed = ", ".join(str(s) for s in unknown[:MAX_LISTED_STATIONS])
        more = f" et {len(unknown) - MAX_LISTED_STATIONS} autre(s)" if len(unknown) > MAX_LISTED_STATIONS else ""
        parts.append(f"{len(unknown)} station(s) inconnue(s) du référentiel ({listed}{more})")
    if unmapped:
        parts.append("carburant(s) absent(s) de la table carburant : " + ", ".join(sorted(unmapped)))
    return "; ".join(parts) or None


def run_collection(settings: Settings, *, fetch=fetch_stations, connect=psycopg2.connect) -> RunResult:
    """Never raises for a data or network problem: the outcome is the returned status and the journal row.

    Raises only if the database itself cannot be reached (there is then nowhere to write the journal).
    """
    conn = connect(settings.dsn, options="-c search_path=datacarbu")   # whatever the account's own settings
    collect_id = None
    got_lock = False
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT pg_try_advisory_lock(hashtext(%s))", (LOCK_KEY,))
            got_lock = cur.fetchone()[0]
            cur.execute(
                """INSERT INTO collecte_api (source, statut, message_erreur)
                   VALUES (%s, 'echec', %s) RETURNING id_collecte""",
                (SOURCE_CODE, IN_PROGRESS if got_lock else None),
            )
            collect_id = cur.fetchone()[0]
        conn.commit()
        if not got_lock:
            result = RunResult("echec", message="Une collecte précédente est encore en cours : exécution abandonnée.",
                               collect_id=collect_id)
            _finish(conn, collect_id, result)
            return result

        result = RunResult("echec", collect_id=collect_id)
        try:
            fetched = fetch(settings)
            result.http_status = fetched.http_status
            with conn.cursor() as cur:
                cur.execute("UPDATE collecte_api SET url_appel = %s WHERE id_collecte = %s",
                            (fetched.url[:255], collect_id))
                readings, stats = extract_readings(fetched.records, load_fuel_ids(cur))
                loaded = insert_new_readings(cur, readings, collect_id)
            conn.commit()
            result.received = stats.received
            result.inserted = loaded.inserted
            result.ignored = max(0, stats.received - loaded.inserted)
            result.message = _partial_message(stats.invalid, loaded.unknown_stations, stats.unmapped_fuels)
            result.status = "partiel" if result.message else "succes"
        except SourceError as exc:
            conn.rollback()
            result.http_status, result.message = exc.http_status, str(exc)
        except Exception as exc:            # a bug or a database error must not break the next runs
            conn.rollback()
            log.exception("collection failed")
            result.message = f"{type(exc).__name__}: {exc}"
        _finish(conn, collect_id, result)
        return result
    finally:
        if got_lock:
            with conn.cursor() as cur:
                cur.execute("SELECT pg_advisory_unlock(hashtext(%s))", (LOCK_KEY,))
            conn.commit()
        conn.close()
