"""Tests against a real PostgreSQL. Skipped unless DATACARBU_TEST_DSN points to a database named *_test."""
import os
import pathlib
import subprocess
import threading

import psycopg2
import pytest

from datacarbu_collector.config import Settings
from datacarbu_collector.run import run_collection
from datacarbu_collector.source import FetchResult, SourceError

DSN = os.environ.get("DATACARBU_TEST_DSN")
MIGRATIONS = pathlib.Path(__file__).resolve().parents[3] / "db"

pytestmark = pytest.mark.skipif(not DSN, reason="DATACARBU_TEST_DSN not set")

DATE1 = "2026-12-16T08:30:00+01:00"
DATE2 = "2026-12-16T09:45:00+01:00"


def _dbname(dsn):
    return psycopg2.extensions.parse_dsn(dsn).get("dbname", "")


@pytest.fixture(scope="module", autouse=True)
def schema():
    assert _dbname(DSN).endswith("_test"), "refusing to touch a database whose name does not end in _test"
    for script in ("migrations/01_creation_tables.sql", "migrations/07_collecte_automatisee.sql"):
        subprocess.run(["psql", DSN, "-q", "-v", "ON_ERROR_STOP=1", "-f", script],
                       cwd=MIGRATIONS, check=True, capture_output=True)
    conn = psycopg2.connect(DSN)
    with conn, conn.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        cur.execute("INSERT INTO carburant (carburant_id, libelle) VALUES (1,'Gazole'),(2,'E10'),(3,'SP95'),"
                    "(4,'SP98'),(5,'E85'),(6,'GPLc') ON CONFLICT DO NOTHING")
    conn.close()


@pytest.fixture(autouse=True)
def clean():
    conn = psycopg2.connect(DSN)
    with conn, conn.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        cur.execute("TRUNCATE releve_prix, collecte_api RESTART IDENTITY CASCADE")
        cur.execute("DELETE FROM station")
        cur.execute("INSERT INTO station (station_id, adresse, code_postal, statut_coordonnees, type_implantation) VALUES "
                    "(83000001,'1 rue A','83000','standard','R'),(83000002,'2 rue B','83000','standard','R')")
    conn.close()


def settings():
    return Settings(dsn=DSN)


def fetcher(records):
    return lambda s: FetchResult(records=records, http_status=200, url="https://example.test/export")


def q(sql):
    conn = psycopg2.connect(DSN)
    with conn, conn.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        cur.execute(sql)
        rows = cur.fetchall()
    conn.close()
    return rows


def rec(station=83000001, date=DATE1, price=1.789):
    return {"id": station, "gazole_prix": price, "gazole_maj": date, "e10_prix": price + 0.05, "e10_maj": date}


def test_first_run_inserts_everything_and_journals():
    result = run_collection(settings(), fetch=fetcher([rec(), rec(83000002)]))
    assert (result.status, result.received, result.inserted, result.ignored) == ("succes", 4, 4, 0)
    assert q("SELECT count(*) FROM releve_prix")[0][0] == 4
    statut, recues, inserees, ignorees, fin, code = q(
        "SELECT statut, nb_lignes_recues, nb_lignes_inserees, nb_lignes_ignorees, date_fin, code_http FROM collecte_api")[0]
    assert (statut, recues, inserees, ignorees, code) == ("succes", 4, 4, 0, 200) and fin is not None


def test_second_identical_run_inserts_nothing():
    run_collection(settings(), fetch=fetcher([rec()]))
    second = run_collection(settings(), fetch=fetcher([rec()]))
    assert (second.status, second.inserted, second.ignored) == ("succes", 0, 2)
    assert q("SELECT count(*) FROM releve_prix")[0][0] == 2
    assert q("SELECT count(*) FROM collecte_api")[0][0] == 2


def test_newer_publication_is_inserted_older_is_ignored():
    run_collection(settings(), fetch=fetcher([rec(date=DATE2)]))
    older = run_collection(settings(), fetch=fetcher([rec(date=DATE1, price=1.5)]))
    assert older.inserted == 0
    newer = run_collection(settings(), fetch=fetcher([rec(date="2026-12-16T11:00:00+01:00", price=1.6)]))
    assert newer.inserted == 2
    assert q("SELECT count(*) FROM releve_prix WHERE carburant_id = 1")[0][0] == 2


def test_unknown_station_gives_partial_and_does_not_block_others():
    result = run_collection(settings(), fetch=fetcher([rec(99999999), rec(83000001)]))
    assert result.status == "partiel" and result.inserted == 2 and "99999999" in result.message
    assert q("SELECT count(*) FROM releve_prix")[0][0] == 2


def test_invalid_record_does_not_block_valid_ones():
    bad = {"id": 83000002, "gazole_prix": "abc", "gazole_maj": DATE1}
    result = run_collection(settings(), fetch=fetcher([bad, rec()]))
    assert result.status == "partiel" and result.inserted == 2


def test_anomalous_price_is_stored_and_flagged():
    run_collection(settings(), fetch=fetcher([rec(price=9.0)]))
    assert q("SELECT bool_and(est_anomalie) FROM releve_prix WHERE carburant_id = 1")[0][0] is True


def test_fetch_failure_is_journaled_and_next_run_works():
    def broken(s):
        raise SourceError("The price API stayed unavailable after 4 attempts (HTTP 503)", 503)
    failed = run_collection(settings(), fetch=broken)
    assert failed.status == "echec"
    statut, message, code = q("SELECT statut, message_erreur, code_http FROM collecte_api")[0]
    assert statut == "echec" and "503" in message and code == 503
    ok = run_collection(settings(), fetch=fetcher([rec()]))
    assert ok.status == "succes" and ok.inserted == 2


def test_unexpected_error_is_journaled_and_rolled_back():
    def explode(s):
        raise RuntimeError("boom")
    assert run_collection(settings(), fetch=explode).status == "echec"
    assert "boom" in q("SELECT message_erreur FROM collecte_api")[0][0]
    assert run_collection(settings(), fetch=fetcher([rec()])).status == "succes"


def test_overlapping_run_is_refused():
    started, release = threading.Event(), threading.Event()

    def slow(s):
        started.set()
        release.wait(10)
        return FetchResult([rec()], 200, "https://example.test/export")

    first = {}
    t = threading.Thread(target=lambda: first.update(r=run_collection(settings(), fetch=slow)))
    t.start()
    assert started.wait(10)
    second = run_collection(settings(), fetch=fetcher([rec()]))
    release.set()
    t.join(15)
    assert second.status == "echec" and "encore en cours" in second.message
    assert first["r"].status == "succes"
    assert q("SELECT count(*) FROM releve_prix")[0][0] == 2


def test_interrupted_run_leaves_a_visible_trace():
    # The journal row is written before the download: a killed process leaves 'echec' + explanation.
    conn = psycopg2.connect(DSN)
    with conn, conn.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        cur.execute("INSERT INTO collecte_api (source, statut, message_erreur) VALUES ('MINEFI_INSTANT','echec','x')")
    conn.close()
    assert run_collection(settings(), fetch=fetcher([rec()])).status == "succes"
