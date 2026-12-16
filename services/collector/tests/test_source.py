import gzip
import io
import json
import urllib.error
from email.message import Message

import pytest

from datacarbu_collector.config import Settings
from datacarbu_collector.source import SourceError, build_url, fetch_stations

SETTINGS = Settings(dsn="unused", min_records=2, max_attempts=4, backoff_s=2)
DATA = [{"id": 1}, {"id": 2}]


class Resp(io.BytesIO):
    def __init__(self, body: bytes, status=200, headers=None):
        super().__init__(body)
        self.status = status
        self.headers = headers or {}

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def http_error(code, retry_after=None):
    h = Message()
    if retry_after:
        h["Retry-After"] = retry_after
    return urllib.error.HTTPError("u", code, "x", h, None)


def scripted(*steps):
    """Opener returning/raising each step in turn."""
    calls = []

    def opener(request, timeout):
        calls.append(timeout)
        step = steps[len(calls) - 1]
        if isinstance(step, Exception):
            raise step
        return step
    opener.calls = calls
    return opener


def ok():
    return Resp(json.dumps(DATA).encode())


def test_url_asks_paris_time_and_only_needed_fields():
    url = build_url()
    assert "timezone=Europe%2FParis" in url and "gazole_prix" in url and "geom" not in url


def test_success_first_try():
    waits = []
    out = fetch_stations(SETTINGS, opener=scripted(ok()), sleep=waits.append)
    assert out.records == DATA and waits == []


def test_retries_network_errors_with_backoff_then_succeeds():
    waits = []
    opener = scripted(urllib.error.URLError("down"), TimeoutError(), http_error(503), ok())
    out = fetch_stations(SETTINGS, opener=opener, sleep=waits.append)
    assert out.records == DATA and waits == [2, 4, 8] and opener.calls == [120.0] * 4


def test_429_honours_retry_after():
    waits = []
    fetch_stations(SETTINGS, opener=scripted(http_error(429, "7"), ok()), sleep=waits.append)
    assert waits == [7]


def test_404_is_not_retried():
    opener = scripted(http_error(404))
    with pytest.raises(SourceError) as exc:
        fetch_stations(SETTINGS, opener=opener, sleep=lambda s: None)
    assert exc.value.http_status == 404 and len(opener.calls) == 1


def test_gives_up_after_max_attempts():
    opener = scripted(*[http_error(503)] * 4)
    with pytest.raises(SourceError) as exc:
        fetch_stations(SETTINGS, opener=opener, sleep=lambda s: None)
    assert "4 attempts" in str(exc.value) and exc.value.http_status == 503


def test_truncated_json_is_retried():
    waits = []
    out = fetch_stations(SETTINGS, opener=scripted(Resp(b'[{"id": 1},'), ok()), sleep=waits.append)
    assert out.records == DATA and len(waits) == 1


def test_too_few_records_is_rejected_without_retry():
    opener = scripted(Resp(b'[{"id": 1}]'))
    with pytest.raises(SourceError, match="only 1 stations"):
        fetch_stations(SETTINGS, opener=opener, sleep=lambda s: None)


def test_non_list_answer_is_rejected():
    with pytest.raises(SourceError, match="list of stations"):
        fetch_stations(SETTINGS, opener=scripted(Resp(b'{"error": "x"}')), sleep=lambda s: None)


def test_gzip_body_is_decoded():
    body = gzip.compress(json.dumps(DATA).encode())
    out = fetch_stations(SETTINGS, opener=scripted(Resp(body, headers={"Content-Encoding": "gzip"})))
    assert out.records == DATA
