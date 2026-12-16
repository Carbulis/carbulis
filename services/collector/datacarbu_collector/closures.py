"""Closures of stations (INV-2), read from the daily file of the ministry.

The instant feed has no closure field. The daily file is a zipped XML: one <pdv id="..."> per station, each
with optional <fermeture type="T|D" debut="AAAA-MM-JJTHH:mm:ss" fin="..."/> nodes (checked on the real file of
2026-12-15: type is a letter, T = temporaire, D = définitive; fin is empty when no end is announced).
Nothing is ever deleted: a closure that disappears from the file simply stops being "seen"
(column derniere_vue), which the view v_fermeture_en_cours uses.
"""
import io
import logging
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import dataclass
from datetime import datetime

import psycopg2
from psycopg2.extras import execute_values

from .config import MAX_XML_BYTES, MIN_DAILY_STATIONS, SOURCE_CLOSURES, Settings, closures_url
from .source import RETRY_STATUSES, USER_AGENT, SourceError, _retry_delay

log = logging.getLogger("datacarbu_collector")

LOCK_KEY = "datacarbu_closures"
MAX_MESSAGE = 1000
IN_PROGRESS = "Exécution en cours ou interrompue avant la fin."
MIN_YEAR, MAX_YEAR = 2000, 2100

# Stored as in the schema (script 01): 'T' = temporaire, 'D' = définitive.
TYPE_ALIASES = {
    "d": "D", "t": "T",                                   # what the real file uses
    "definitive": "D", "definitif": "D", "définitive": "D", "définitif": "D",
    "temporaire": "T", "temporary": "T",
}


@dataclass(frozen=True)
class Closure:
    station_id: int
    kind: str                       # T (temporaire) | D (définitive)
    start: datetime                 # naive, Paris time
    end: datetime | None


@dataclass
class ParseStats:
    stations: int = 0               # <pdv> nodes in the file
    received: int = 0               # <fermeture> nodes
    invalid: int = 0                # unusable type, date or station identifier


def _parse_date(raw) -> datetime | None:
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        parsed = datetime.fromisoformat(raw.strip())
    except ValueError:
        return None
    if not MIN_YEAR <= parsed.year <= MAX_YEAR:
        return None
    return parsed.replace(tzinfo=None)


def parse_closures(xml_bytes: bytes) -> tuple[list[Closure], ParseStats]:
    """Never raises on a bad closure (it is counted). Raises ValueError if the file is not usable XML."""
    head = xml_bytes[:4096].upper()
    if b"<!DOCTYPE" in head or b"<!ENTITY" in head:      # no entity tricks in a file we do not control
        raise ValueError("XML with a DOCTYPE or entities refused")
    stats = ParseStats()
    closures: dict[tuple, Closure] = {}
    try:
        for _, node in ET.iterparse(io.BytesIO(xml_bytes), events=("end",)):
            if node.tag != "pdv":
                continue
            stats.stations += 1
            try:
                station_id = int(node.get("id", ""))
            except ValueError:
                station_id = None
            for node_closure in node.findall("fermeture"):
                stats.received += 1
                kind = TYPE_ALIASES.get((node_closure.get("type") or "").strip().lower())
                start = _parse_date(node_closure.get("debut"))
                raw_end = (node_closure.get("fin") or "").strip()
                end = _parse_date(raw_end) if raw_end else None
                if (station_id is None or station_id <= 0 or kind is None or start is None
                        or (raw_end and end is None) or (end is not None and end < start)):
                    stats.invalid += 1
                    continue
                closures[(station_id, start)] = Closure(station_id, kind, start, end)
            node.clear()
    except ET.ParseError as exc:
        raise ValueError(f"invalid XML: {exc}") from exc
    return list(closures.values()), stats


def _unzip(body: bytes) -> bytes:
    if not zipfile.is_zipfile(io.BytesIO(body)):
        if body[:2] == b"PK":                             # a zip signature without a valid archive: truncated download
            raise zipfile.BadZipFile("truncated or corrupt zip")
        return body                                       # plain XML
    with zipfile.ZipFile(io.BytesIO(body)) as archive:
        members = [m for m in archive.infolist() if m.filename.lower().endswith(".xml")]
        if not members:
            raise ValueError("no XML file inside the zip")
        if members[0].file_size > MAX_XML_BYTES:
            raise ValueError("XML file too large")
        return archive.read(members[0])


def fetch_daily_file(settings: Settings, *, opener=urllib.request.urlopen, sleep=time.sleep) -> tuple[bytes, int, str]:
    """Returns (xml bytes, http status, url). Same retry policy as the price feed; a truncated zip is retried."""
    url = closures_url()
    request = urllib.request.Request(url, headers={"Accept": "application/zip, application/xml", "User-Agent": USER_AGENT})
    last_error, last_status = "no attempt made", None
    for attempt in range(1, settings.max_attempts + 1):
        retry_after = None
        try:
            with opener(request, timeout=settings.timeout_s) as response:
                status = response.status
                body = response.read(MAX_XML_BYTES + 1)
            if len(body) > MAX_XML_BYTES:
                raise SourceError("The daily file is too large", status)
            return _unzip(body), status, url
        except SourceError:
            raise
        except urllib.error.HTTPError as exc:
            last_status, last_error = exc.code, f"HTTP {exc.code}"
            retry_after = exc.headers.get("Retry-After") if exc.headers else None
            if exc.code not in RETRY_STATUSES:
                raise SourceError(f"The daily file answered {last_error}", exc.code) from exc
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, ValueError, EOFError,
                zipfile.BadZipFile) as exc:
            last_error = f"{type(exc).__name__}: {exc}"[:200]
        if attempt < settings.max_attempts:
            sleep(_retry_delay(settings, attempt, retry_after))
    raise SourceError(f"The daily file stayed unavailable after {settings.max_attempts} attempts ({last_error})", last_status)


def store_closures(cur, closures: list[Closure], collect_id: int) -> tuple[int, list[int]]:
    """Upsert. Returns (new closures, unknown station ids). An end date that appears later updates the row."""
    cur.execute("CREATE TEMP TABLE tmp_closure (station_id integer, kind char(1), start timestamp, "
                "stop timestamp) ON COMMIT DROP")
    execute_values(cur, "INSERT INTO tmp_closure VALUES %s",
                   [(c.station_id, c.kind, c.start, c.end) for c in closures], page_size=5000)
    cur.execute("""SELECT DISTINCT t.station_id FROM tmp_closure t
                   LEFT JOIN station s ON s.station_id = t.station_id WHERE s.station_id IS NULL ORDER BY 1""")
    unknown = [row[0] for row in cur.fetchall()]
    cur.execute(
        """INSERT INTO fermeture (station_id, fermeture_debut, fermeture_type, fermeture_fin, derniere_vue, id_collecte)
           SELECT t.station_id, t.start, t.kind, t.stop, now(), %s
           FROM tmp_closure t JOIN station s ON s.station_id = t.station_id
           ON CONFLICT (station_id, fermeture_debut) DO UPDATE
             SET fermeture_type = EXCLUDED.fermeture_type, fermeture_fin = EXCLUDED.fermeture_fin,
                 derniere_vue = now(), id_collecte = EXCLUDED.id_collecte
           RETURNING (xmax = 0)""",
        (collect_id,),
    )
    return sum(1 for (is_new,) in cur.fetchall() if is_new), unknown


def _finish(conn, collect_id, status, received, inserted, ignored, http_status, message):
    with conn.cursor() as cur:
        cur.execute(
            """UPDATE collecte_api SET date_fin = clock_timestamp(), code_http = %s, statut = %s,
                      nb_lignes_recues = %s, nb_lignes_inserees = %s, nb_lignes_ignorees = %s, message_erreur = %s
               WHERE id_collecte = %s""",
            (http_status, status, received, inserted, ignored, (message or None) and message[:MAX_MESSAGE], collect_id))
    conn.commit()


def run_closures(settings: Settings, *, fetch=fetch_daily_file, connect=psycopg2.connect) -> dict:
    """One run = one journal row (source MINEFI_FERMETURES). Data or network problems never raise:
    the outcome is the returned status. Raises only if the database cannot be reached."""
    conn = connect(settings.dsn, options="-c search_path=datacarbu")
    collect_id, got_lock = None, False
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT pg_try_advisory_lock(hashtext(%s))", (LOCK_KEY,))
            got_lock = cur.fetchone()[0]
            cur.execute("INSERT INTO collecte_api (source, statut, message_erreur) VALUES (%s, 'echec', %s) "
                        "RETURNING id_collecte", (SOURCE_CLOSURES, IN_PROGRESS if got_lock else None))
            collect_id = cur.fetchone()[0]
        conn.commit()
        if not got_lock:
            message = "Une collecte des fermetures est encore en cours : exécution abandonnée."
            _finish(conn, collect_id, "echec", 0, 0, 0, None, message)
            return {"statut": "echec", "message": message}

        status, received, inserted, http_status, message = "echec", 0, 0, None, None
        try:
            body, http_status, url = fetch(settings)
            with conn.cursor() as cur:
                cur.execute("UPDATE collecte_api SET url_appel = %s WHERE id_collecte = %s", (url[:255], collect_id))
            closures, stats = parse_closures(body)
            if stats.stations < MIN_DAILY_STATIONS:
                raise SourceError(f"Le fichier ne contient que {stats.stations} stations "
                                  f"(au moins {MIN_DAILY_STATIONS} attendues) : ignoré, rien enregistré.", http_status)
            received = stats.received
            with conn.cursor() as cur:
                inserted, unknown = store_closures(cur, closures, collect_id)
            conn.commit()
            parts = []
            if stats.invalid:
                parts.append(f"{stats.invalid} fermeture(s) inutilisable(s) (type, date ou identifiant invalide)")
            if unknown:
                parts.append(f"{len(unknown)} station(s) inconnue(s) du référentiel ({', '.join(map(str, unknown[:10]))})")
            message = "; ".join(parts) or None
            status = "partiel" if message else "succes"
        except SourceError as exc:
            conn.rollback()
            http_status, message = exc.http_status or http_status, str(exc)
        except Exception as exc:                          # a bug or a bad file must not break the next runs
            conn.rollback()
            log.exception("closures failed")
            message = f"{type(exc).__name__}: {exc}"
        _finish(conn, collect_id, status, received, inserted, max(0, received - inserted), http_status, message)
        return {"statut": status, "recues": received, "inserees": inserted, "message": message}
    finally:
        if got_lock:
            with conn.cursor() as cur:
                cur.execute("SELECT pg_advisory_unlock(hashtext(%s))", (LOCK_KEY,))
            conn.commit()
        conn.close()
