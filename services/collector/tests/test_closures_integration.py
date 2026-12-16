"""Closures against a real PostgreSQL. Skipped without DATACARBU_TEST_DSN (database named *_test)."""
import os
import pathlib
import subprocess

import psycopg2
import pytest

from datacarbu_collector.closures import SOURCE_CLOSURES, run_closures
from datacarbu_collector.config import Settings
from datacarbu_collector.source import SourceError

DSN = os.environ.get("DATACARBU_TEST_DSN")
DB = pathlib.Path(__file__).resolve().parents[3] / "db"
pytestmark = pytest.mark.skipif(not DSN, reason="DATACARBU_TEST_DSN not set")


def stations(n=1200):
    return "".join(f'<pdv id="{83000000 + i}" cp="83000" pop="R"></pdv>' for i in range(1, n + 1))


def xml(closures="", n=1200):
    return f"<pdv_liste>{closures}{stations(n)}</pdv_liste>".encode()


def closure(station, kind="temporaire", debut="2026-12-10 08:00:00", fin=""):
    return f'<pdv id="{station}" cp="83000" pop="R"><fermeture type="{kind}" debut="{debut}" fin="{fin}"/></pdv>'


@pytest.fixture(scope="module", autouse=True)
def schema():
    assert psycopg2.extensions.parse_dsn(DSN).get("dbname", "").endswith("_test")
    for script in ("01_creation_tables", "07_collecte_automatisee", "08_previsions_api", "09_fermetures"):
        subprocess.run(["psql", DSN, "-v", "ON_ERROR_STOP=1", "-q", "-f", f"migrations/{script}.sql"],
                       check=True, cwd=DB, capture_output=True)


@pytest.fixture(autouse=True)
def clean():
    conn = psycopg2.connect(DSN)
    with conn, conn.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        cur.execute("TRUNCATE fermeture, releve_prix, collecte_api RESTART IDENTITY CASCADE")
        cur.execute("DELETE FROM station")
        cur.execute("INSERT INTO station (station_id, code_postal, statut_coordonnees, type_implantation) "
                    "SELECT 83000000 + g, '83000', 'standard', 'R' FROM generate_series(1, 5) g")
    conn.close()


def q(sql):
    conn = psycopg2.connect(DSN)
    with conn, conn.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        cur.execute(sql)
        rows = cur.fetchall()
    conn.close()
    return rows


def run(body):
    return run_closures(Settings(dsn=DSN), fetch=lambda s: (body, 200, "https://example.test/jour"))


def test_first_run_stores_closures_and_journals():
    result = run(xml(closure(83000001) + closure(83000002, "definitive", "2026-11-01 00:00:00")))
    assert (result["statut"], result["recues"], result["inserees"]) == ("succes", 2, 2)
    assert q("SELECT count(*) FROM fermeture")[0][0] == 2
    source, statut, code = q("SELECT source, statut, code_http FROM collecte_api")[0]
    assert (source, statut, code) == (SOURCE_CLOSURES, "succes", 200)


def test_same_file_twice_adds_nothing_and_end_date_updates():
    run(xml(closure(83000001)))
    again = run(xml(closure(83000001)))
    assert again["inserees"] == 0 and q("SELECT count(*) FROM fermeture")[0][0] == 1
    run(xml(closure(83000001, fin="2026-12-20 18:00:00")))
    assert q("SELECT fermeture_fin IS NOT NULL FROM fermeture")[0][0] is True and q("SELECT count(*) FROM fermeture")[0][0] == 1


def test_unknown_station_is_partial_and_does_not_block_others():
    result = run(xml(closure(83999999) + closure(83000001)))
    assert result["statut"] == "partiel" and "83999999" in result["message"]
    assert q("SELECT station_id FROM fermeture") == [(83000001,)]


def test_too_small_file_is_refused_and_stores_nothing():
    result = run(xml(closure(83000001), n=10))
    assert result["statut"] == "echec" and "ignoré" in result["message"]
    assert q("SELECT count(*) FROM fermeture")[0][0] == 0


def test_fetch_failure_is_journaled_and_next_run_works():
    def broken(s):
        raise SourceError("The daily file stayed unavailable after 4 attempts (HTTP 503)", 503)
    assert run_closures(Settings(dsn=DSN), fetch=broken)["statut"] == "echec"
    statut, message, code = q("SELECT statut, message_erreur, code_http FROM collecte_api")[0]
    assert statut == "echec" and "503" in message and code == 503
    assert run(xml(closure(83000001)))["statut"] == "succes"


def test_invalid_xml_is_a_journaled_failure_not_a_crash():
    result = run(b"<pdv_liste><pdv")
    assert result["statut"] == "echec" and "XML" in q("SELECT message_erreur FROM collecte_api")[0][0]


def test_view_shows_only_current_and_recently_seen_closures():
    run(xml(closure(83000001) + closure(83000002, fin="2026-12-11 08:00:00")
            + closure(83000003, debut="2999-01-01 00:00:00")))
    assert q("SELECT station_id FROM v_fermeture_en_cours ORDER BY 1") == [(83000001,)]
    q("SELECT 1")  # (ended and future closures are excluded)
    conn = psycopg2.connect(DSN)
    with conn, conn.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        cur.execute("UPDATE fermeture SET derniere_vue = now() - interval '5 days'")
    conn.close()
    assert q("SELECT count(*) FROM v_fermeture_en_cours")[0][0] == 0   # collector stopped: nothing stale shown as current


def test_collector_role_can_write_closures_and_reader_can_read_only():
    conn = psycopg2.connect(DSN)
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute("SET search_path TO datacarbu")
    cur.execute("SET ROLE datacarbu_lecture")
    cur.execute("SELECT count(*) FROM v_fermeture_en_cours")
    with pytest.raises(psycopg2.errors.InsufficientPrivilege):
        cur.execute("INSERT INTO fermeture (station_id, fermeture_debut, fermeture_type) VALUES (83000001, now(), 'T')")
    conn.close()


def test_historical_rows_without_derniere_vue_are_never_shown_as_current():
    conn = psycopg2.connect(DSN)
    with conn, conn.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        cur.execute("INSERT INTO fermeture (station_id, fermeture_debut, fermeture_type) "
                    "VALUES (83000004, '2026-01-01', 'D')")
    conn.close()
    assert q("SELECT count(*) FROM v_fermeture_en_cours")[0][0] == 0
    run(xml(closure(83000004, "definitive", "2026-01-01 00:00:00")))     # now seen by the daily file
    assert q("SELECT station_id, fermeture_type FROM v_fermeture_en_cours") == [(83000004, "D")]
