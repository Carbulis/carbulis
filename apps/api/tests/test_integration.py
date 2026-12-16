"""Routes contre un vrai PostgreSQL. Ignoré sans DATACARBU_TEST_DSN (base nommée *_test)."""
import os
import pathlib
import subprocess
from datetime import date, timedelta

import psycopg2
import pytest
from fastapi.testclient import TestClient

from app.auth import digest
from app.config import Settings
from app.db import Database
from app.main import create_app

DSN = os.environ.get("DATACARBU_TEST_DSN")
DB = pathlib.Path(__file__).resolve().parents[3] / "db"
pytestmark = pytest.mark.skipif(not DSN, reason="DATACARBU_TEST_DSN not set")
KEY = "cle-integration"
H = {"X-API-Key": KEY}
TOULON = (43.1242, 5.9280)


@pytest.fixture(scope="module")
def client():
    assert psycopg2.extensions.parse_dsn(DSN).get("dbname", "").endswith("_test")
    for script in ("migrations/01_creation_tables.sql", "migrations/07_collecte_automatisee.sql",
                   "migrations/08_previsions_api.sql"):
        subprocess.run(["psql", DSN, "-v", "ON_ERROR_STOP=1", "-q", "-f", str(DB / script)],
                       check=True, cwd=DB, capture_output=True)
    conn = psycopg2.connect(DSN)
    with conn.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        cur.execute("INSERT INTO carburant VALUES (1,'Gazole'),(2,'E10')")
        cur.execute("INSERT INTO collecte_api (source, statut, date_fin) VALUES ('MINEFI_INSTANT','succes',now()) RETURNING id_collecte")
        cid = cur.fetchone()[0]
        # 1 = proche et la moins chère, 2 = proche mais plus chère, 3 = très proche mais en rupture,
        # 4 = trop loin (Marseille), 5 = coordonnées invalides
        stations = [(1, 43.1300, 5.9300, 'standard'), (2, 43.1250, 5.9350, 'standard'), (3, 43.1243, 5.9281, 'standard'),
                    (4, 43.2965, 5.3698, 'standard'), (5, None, None, 'manquante')]
        for sid, la, lo, st in stations:
            cur.execute("INSERT INTO station (station_id, adresse, code_postal, latitude, longitude, statut_coordonnees,"
                        " type_implantation) VALUES (%s,'rue %s','83000',%s,%s,%s,'R')", (sid, sid, la, lo, st))
        today = date.today()
        prices = {1: 1.659, 2: 1.729, 3: 1.500, 4: 1.400}
        for sid, p in prices.items():
            cur.execute("INSERT INTO releve_prix VALUES (%s,1,%s,%s,FALSE,%s)", (sid, f"{today} 08:00", p, cid))
        cur.execute("INSERT INTO releve_prix VALUES (1,1,%s,9.999,TRUE,%s)", (f"{today} 09:00", cid))   # anomalie ignorée
        cur.execute("INSERT INTO rupture VALUES (3,1,%s,NULL,'temporaire')", (f"{today} 07:00",))
        cur.execute("INSERT INTO horaire_jour VALUES (1,1,FALSE),(1,2,TRUE)")
        cur.execute("INSERT INTO creneau VALUES (1,1,1,'07:00','12:00'),(1,1,2,'14:00','19:00')")
        for i in range(1, 8):
            cur.execute("INSERT INTO prevision VALUES (1,%s,%s,1.66,1.64,1.68,'flat','medium',14,%s)",
                        (today, today + timedelta(days=i), cid))
    conn.commit()
    conn.close()
    settings = Settings(dsn=DSN, api_keys={digest(KEY): "test"}, cors_origins=[])
    with TestClient(create_app(settings, Database(DSN))) as c:
        yield c


def test_sante_publique_donne_la_derniere_collecte(client):
    r = client.get("/sante")
    assert r.status_code == 200 and r.json()["derniere_collecte"]["statut"] == "succes"


def test_carburants(client):
    assert [f["libelle"] for f in client.get("/v1/carburants", headers=H).json()] == ["Gazole", "E10"]


def test_stations_proches_classees_par_prix_ruptures_a_part(client):
    r = client.get(f"/v1/stations/proches?lat={TOULON[0]}&lon={TOULON[1]}&carburant=GAZOLE&rayon_km=10", headers=H)
    assert r.status_code == 200
    body = r.json()
    assert [s["station_id"] for s in body["stations"]] == [1, 2]            # 3 en rupture, 4 trop loin, 5 sans coordonnées
    assert body["stations"][0]["prix"] == 1.659                              # l'anomalie 9,999 est ignorée
    assert [s["station_id"] for s in body["ruptures_en_cours"]] == [3]
    assert all(s["distance_km"] <= 10 for s in body["stations"])
    # heure de Paris avec son décalage (08:00 inséré sans fuseau), quel que soit le fuseau du serveur
    assert body["stations"][0]["date_publication"][11:] in ("08:00:00+01:00", "08:00:00+02:00")


def test_rayon_plus_large_inclut_marseille(client):
    r = client.get(f"/v1/stations/proches?lat={TOULON[0]}&lon={TOULON[1]}&rayon_km=100&limite=1", headers=H).json()
    assert [s["station_id"] for s in r["stations"]] == [4]                   # la moins chère, limite=1


def test_fiche_station_prix_et_horaires(client):
    r = client.get("/v1/stations/1", headers=H).json()
    assert r["prix"][0]["carburant"] == "Gazole" and r["prix"][0]["prix"] == 1.659
    assert r["horaires"][0] == {"jour": "Lundi", "ferme": False,
                                "creneaux": [{"ouverture": "07:00", "fermeture": "12:00"},
                                             {"ouverture": "14:00", "fermeture": "19:00"}]}
    assert r["horaires"][1]["ferme"] is True
    assert client.get("/v1/stations/999", headers=H).status_code == 404


def test_historique_et_previsions(client):
    h = client.get("/v1/prix/historique?carburant=gazole&jours=5", headers=H).json()
    assert h["carburant"] == "Gazole" and h["serie"][-1]["nb_stations"] == 4
    p = client.get("/v1/previsions?carburant=gazole", headers=H).json()
    assert len(p["points"]) == 7 and p["confiance"] == "medium"
    assert client.get("/v1/previsions?carburant=e10", headers=H).status_code == 404   # pas assez de données
    assert client.get("/v1/previsions?carburant=kerosene", headers=H).status_code == 404


def test_compte_en_lecture_seule_ne_peut_rien_ecrire():
    # La session de l'API est en lecture seule : même un compte puissant ne peut pas écrire par ce chemin.
    db = Database(DSN)
    with pytest.raises(psycopg2.Error):
        with db.cursor() as cur:
            cur.execute("DELETE FROM releve_prix")
    db.close()
