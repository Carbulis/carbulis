"""Accès par clé : tests sans base de données (une fausse base suffit, elle ne doit pas être appelée sans clé)."""
from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient

from app.auth import client_for, digest
from app.config import ConfigError, Settings
from app.main import create_app

KEY = "cle-de-test-client-pilote"
KEYS = {digest(KEY): "pilote-a"}


class FakeDb:
    called = False

    @contextmanager
    def cursor(self):
        FakeDb.called = True
        raise AssertionError("la base ne doit pas être appelée sans clé valide")
        yield


@pytest.fixture()
def client():
    FakeDb.called = False
    return TestClient(create_app(Settings(dsn="x", api_keys=KEYS, cors_origins=[]), FakeDb()))


def test_client_for_reconnait_une_cle_valide_et_refuse_le_reste():
    assert client_for(KEY, KEYS) == "pilote-a"
    assert client_for("autre", KEYS) is None
    assert client_for("", KEYS) is None and client_for(None, KEYS) is None


@pytest.mark.parametrize("path", ["/v1/carburants", "/v1/stations/proches?lat=43.1&lon=5.9",
                                  "/v1/stations/1", "/v1/prix/historique", "/v1/previsions"])
def test_routes_v1_refusent_sans_cle_ou_avec_mauvaise_cle(client, path):
    assert client.get(path).status_code == 401
    assert client.get(path, headers={"X-API-Key": "mauvaise"}).status_code == 401
    assert not FakeDb.called


def test_parametres_invalides_refuses_avant_toute_requete(client):
    h = {"X-API-Key": KEY}
    assert client.get("/v1/stations/proches?lat=200&lon=5", headers=h).status_code == 422
    assert client.get("/v1/stations/proches?lat=43&lon=5&rayon_km=5000", headers=h).status_code == 422
    assert client.get("/v1/stations/proches?lat=43&lon=5&limite=1000", headers=h).status_code == 422
    assert client.get("/v1/prix/historique?jours=5000", headers=h).status_code == 422
    assert not FakeDb.called


def test_sante_est_publique_et_repond_503_si_la_base_tombe(client):
    assert client.get("/sante").status_code == 503


def test_configuration_cles_mal_formees(monkeypatch):
    monkeypatch.setenv("DATACARBU_API_DSN", "x")
    monkeypatch.setenv("API_KEYS", "client-sans-empreinte")
    with pytest.raises(ConfigError):
        Settings.from_env()
    monkeypatch.setenv("API_KEYS", f"a:{digest('k')},b:{digest('j')}")
    assert set(Settings.from_env().api_keys.values()) == {"a", "b"}
    monkeypatch.delenv("DATACARBU_API_DSN")
    with pytest.raises(ConfigError):
        Settings.from_env()
