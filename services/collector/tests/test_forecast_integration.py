"""Prévision contre un vrai PostgreSQL. Ignoré sans DATACARBU_TEST_DSN (base nommée *_test)."""
import os
import pathlib
import subprocess
from datetime import date, timedelta

import psycopg2
import pytest

from datacarbu_collector.config import Settings
from datacarbu_collector.forecast import MIN_N_PER_DAY, SOURCE_CODE, run_forecast

DSN = os.environ.get("DATACARBU_TEST_DSN")
DB = pathlib.Path(__file__).resolve().parents[3] / "db"
pytestmark = pytest.mark.skipif(not DSN, reason="DATACARBU_TEST_DSN not set")


@pytest.fixture(scope="module", autouse=True)
def schema():
    assert psycopg2.extensions.parse_dsn(DSN).get("dbname", "").endswith("_test")
    for script in ("migrations/01_creation_tables.sql", "migrations/07_collecte_automatisee.sql",
                   "migrations/08_previsions_api.sql"):
        subprocess.run(["psql", DSN, "-v", "ON_ERROR_STOP=1", "-q", "-f", str(DB / script)],
                       check=True, cwd=DB, capture_output=True)


@pytest.fixture()
def conn():
    c = psycopg2.connect(DSN)
    with c.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        cur.execute("TRUNCATE prevision, releve_prix, collecte_api, carburant, station CASCADE")
        cur.execute("INSERT INTO carburant VALUES (1,'Gazole'),(2,'E10')")
    c.commit()
    yield c
    c.close()


def _readings(conn, fuel, per_day, days, base, step):
    with conn.cursor() as cur:
        cur.execute("INSERT INTO collecte_api (source, statut) VALUES ('TEST','succes') RETURNING id_collecte")
        cid = cur.fetchone()[0]
        n = MIN_N_PER_DAY + 20
        for s in range(1, n + 1):
            cur.execute("""INSERT INTO station (station_id, code_postal, statut_coordonnees, type_implantation)
                           VALUES (%s,'75001','standard','R') ON CONFLICT DO NOTHING""", (s,))
        for i in range(days):
            d = date.today() - timedelta(days=days - 1 - i)
            for s in range(1, n + 1):
                cur.execute("INSERT INTO releve_prix VALUES (%s,%s,%s,%s,FALSE,%s)",
                            (s, fuel, f"{d} 08:00", round(base + step * i, 3), cid))
    conn.commit()


def test_prevision_ecrite_pour_le_carburant_avec_assez_de_donnees(conn):
    _readings(conn, 1, 120, 20, 1.60, 0.004)
    res = run_forecast(Settings(dsn=DSN))
    assert res["statut"] == "partiel" and res["lignes_ecrites"] == 7 and res["carburants_sans_prevision"] == 1
    with conn.cursor() as cur:
        cur.execute("SELECT carburant_id, tendance, count(*) FROM prevision GROUP BY 1,2")
        assert cur.fetchall() == [(1, "up", 7)]
        cur.execute("SELECT statut, source, nb_lignes_inserees FROM collecte_api WHERE source=%s", (SOURCE_CODE,))
        assert cur.fetchall() == [("partiel", SOURCE_CODE, 7)]


def test_relancer_le_meme_jour_remplace_sans_doublon(conn):
    _readings(conn, 1, 120, 20, 1.60, 0.0)
    run_forecast(Settings(dsn=DSN))
    run_forecast(Settings(dsn=DSN))
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM prevision")
        assert cur.fetchone()[0] == 7
        cur.execute("SELECT count(*) FROM collecte_api WHERE source=%s", (SOURCE_CODE,))
        assert cur.fetchone()[0] == 2


def test_sans_donnees_le_journal_dit_echec_et_rien_n_est_ecrit(conn):
    res = run_forecast(Settings(dsn=DSN))
    assert res["statut"] == "echec" and res["lignes_ecrites"] == 0
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM prevision")
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT statut FROM collecte_api WHERE source=%s", (SOURCE_CODE,))
        assert cur.fetchall() == [("echec",)]
