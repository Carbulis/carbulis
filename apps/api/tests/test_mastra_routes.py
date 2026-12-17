"""Routes relais vers Mastra : sans base ni vrai serveur Mastra (faux client)."""
from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient

from app.auth import digest
from app.config import ConfigError, Settings
from app.main import create_app
from app.mastra_client import MastraClient, MastraRejected, MastraUnavailable

KEY = "cle-de-test-client-pilote"
H = {"X-API-Key": KEY}
RUN = "run-1234-abcd"


class FakeDb:
    @contextmanager
    def cursor(self):
        raise AssertionError("ces routes ne touchent pas la base")
        yield


class FakeMastra:
    def __init__(self, error=None):
        self.calls, self.error = [], error

    def post(self, path, payload):
        self.calls.append((path, payload))
        if self.error:
            raise self.error
        return {"ok": True, "path": path}


def make(mastra):
    settings = Settings(dsn="x", api_keys={digest(KEY): "pilote-a"}, cors_origins=[])
    return TestClient(create_app(settings, FakeDb(), mastra))


def test_all_routes_need_a_key():
    c = make(FakeMastra())
    for url, body in (("/v1/agent/question", {"question": "bonjour"}), ("/v1/rapports", {}),
                      (f"/v1/rapports/{RUN}/decision", {})):
        assert c.post(url, json=body).status_code == 401


def test_question_is_relayed():
    m = FakeMastra()
    r = make(m).post("/v1/agent/question", json={"question": "  Où faire le plein ?  "}, headers=H)
    assert r.status_code == 200 and m.calls == [("/agent/ask", {"question": "Où faire le plein ?"})]


@pytest.mark.parametrize("body", [{"question": "a"}, {"question": "x" * 1001}, {}, {"question": "ok ok", "autre": 1}])
def test_question_is_validated_before_relay(body):
    m = FakeMastra()
    assert make(m).post("/v1/agent/question", json=body, headers=H).status_code == 422
    assert m.calls == []


def test_report_uses_the_client_of_the_key_not_one_of_the_body():
    m = FakeMastra()
    body = {"code_departement": "83", "carburant": "Gazole", "semaine_du": "2026-12-07"}
    assert make(m).post("/v1/rapports", json=body, headers=H).status_code == 200
    assert m.calls[0] == ("/workflows/weekly-client-report",
                          {"clientId": "pilote-a", "codeDepartement": "83", "carburant": "Gazole", "semaineDu": "2026-12-07"})
    forged = make(m).post("/v1/rapports", json={**body, "clientId": "autre"}, headers=H)
    assert forged.status_code == 422 and len(m.calls) == 1


@pytest.mark.parametrize("patch", [{"code_departement": "8"}, {"carburant": "Kerosene"}, {"semaine_du": "07/12/2026"}])
def test_report_is_validated(patch):
    m = FakeMastra()
    body = {"code_departement": "83", "carburant": "Gazole", "semaine_du": "2026-12-07", **patch}
    assert make(m).post("/v1/rapports", json=body, headers=H).status_code == 422 and m.calls == []


def test_decision_is_relayed_with_mastra_field_names():
    m = FakeMastra()
    body = {"decision": "modifier", "relecteur": "Manelle", "texte_modifie": "Texte final", "note": "ok"}
    assert make(m).post(f"/v1/rapports/{RUN}/decision", json=body, headers=H).status_code == 200
    assert m.calls[0] == (f"/workflows/weekly-client-report/{RUN}/review",
                          {"decision": "modifier", "relecteur": "Manelle", "texteModifie": "Texte final", "note": "ok"})


def test_modify_needs_a_text_and_run_id_is_checked():
    m = FakeMastra()
    c = make(m)
    assert c.post(f"/v1/rapports/{RUN}/decision", json={"decision": "modifier", "relecteur": "M"}, headers=H).status_code == 422
    assert c.post("/v1/rapports/..%2Fhealth/decision", json={"decision": "valider", "relecteur": "M"}, headers=H).status_code in (404, 422)
    assert m.calls == []


def test_not_configured_gives_503():
    assert make(None).post("/v1/agent/question", json={"question": "bonjour"}, headers=H).status_code == 503


def test_mastra_down_gives_502_without_detail():
    r = make(FakeMastra(MastraUnavailable("ConnectionRefusedError"))).post(
        "/v1/agent/question", json={"question": "bonjour"}, headers=H)
    assert r.status_code == 502 and "Connection" not in r.text


def test_mastra_rejection_is_passed_on():
    r = make(FakeMastra(MastraRejected(404, "Rapport introuvable ou déjà traité."))).post(
        f"/v1/rapports/{RUN}/decision", json={"decision": "valider", "relecteur": "M"}, headers=H)
    assert r.status_code == 404 and "introuvable" in r.json()["detail"]


def test_client_sends_the_token_and_hides_it_on_error():
    seen = {}

    class Resp:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def read(self, n=-1): return b'{"ok": true}'

    def opener(request, timeout):
        seen["auth"], seen["url"] = request.get_header("Authorization"), request.full_url
        return Resp()

    token = "t" * 32
    assert MastraClient("http://mastra:4111/", token, opener=opener).post("/agent/ask", {"question": "q"}) == {"ok": True}
    assert seen == {"auth": f"Bearer {token}", "url": "http://mastra:4111/agent/ask"}

    def failing(request, timeout):
        raise OSError(f"cannot reach {request.get_header('Authorization')}")

    with pytest.raises(MastraUnavailable) as exc:
        MastraClient("http://mastra:4111", token, opener=failing).post("/agent/ask", {})
    assert token not in str(exc.value)


def test_config_needs_both_or_none(monkeypatch):
    monkeypatch.setenv("DATACARBU_API_DSN", "x")
    monkeypatch.setenv("MASTRA_URL", "http://mastra:4111")
    monkeypatch.delenv("MASTRA_INTERNAL_TOKEN", raising=False)
    with pytest.raises(ConfigError):
        Settings.from_env()
    monkeypatch.setenv("MASTRA_INTERNAL_TOKEN", "court")
    with pytest.raises(ConfigError):
        Settings.from_env()
    monkeypatch.setenv("MASTRA_INTERNAL_TOKEN", "t" * 32)
    assert Settings.from_env().mastra_url == "http://mastra:4111"


def test_question_rate_limit_is_per_client_and_returns_retry_after():
    from app.rate_limit import SlidingWindowLimiter
    now = [1000.0]
    limiter = SlidingWindowLimiter([(60, 2), (86400, 5)], clock=lambda: now[0])
    m = FakeMastra()
    settings = Settings(dsn="x", api_keys={digest(KEY): "pilote-a", digest("autre-cle-de-test"): "pilote-b"}, cors_origins=[])
    c = TestClient(create_app(settings, FakeDb(), m, limiter))
    ask = lambda key=KEY: c.post("/v1/agent/question", json={"question": "bonjour"}, headers={"X-API-Key": key})
    assert ask().status_code == 200 and ask().status_code == 200
    blocked = ask()
    assert blocked.status_code == 429
    assert 1 <= int(blocked.headers["Retry-After"]) <= 61
    assert len(m.calls) == 2                      # la demande refusée n'atteint jamais Mastra
    assert ask("autre-cle-de-test").status_code == 200   # un autre client n'est pas touché
    now[0] += 61
    assert ask().status_code == 200               # la fenêtre d'une minute est passée


def test_rate_limit_does_not_apply_to_reports_and_unauthenticated_calls_are_not_counted():
    from app.rate_limit import SlidingWindowLimiter
    limiter = SlidingWindowLimiter([(60, 1)], clock=lambda: 0.0)
    settings = Settings(dsn="x", api_keys={digest(KEY): "pilote-a"}, cors_origins=[])
    c = TestClient(create_app(settings, FakeDb(), FakeMastra(), limiter))
    for _ in range(3):
        assert c.post("/v1/agent/question", json={"question": "bonjour"}).status_code == 401
    assert c.post("/v1/agent/question", json={"question": "bonjour"}, headers=H).status_code == 200


def test_limiter_rejects_invalid_limits_and_config_reads_env(monkeypatch):
    from app.rate_limit import SlidingWindowLimiter
    with pytest.raises(ValueError):
        SlidingWindowLimiter([(60, 0)])
    monkeypatch.setenv("DATACARBU_API_DSN", "x")
    monkeypatch.setenv("AGENT_RATE_PER_MINUTE", "3")
    assert Settings.from_env().agent_per_minute == 3 and Settings.from_env().agent_per_day == 200
    monkeypatch.setenv("AGENT_RATE_PER_MINUTE", "zéro")
    with pytest.raises(ConfigError):
        Settings.from_env()
