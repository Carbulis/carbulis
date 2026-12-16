import io
import urllib.error
import zipfile
from datetime import datetime
from email.message import Message

import pytest

from datacarbu_collector.closures import fetch_daily_file, parse_closures
from datacarbu_collector.config import ConfigError, Settings, closures_url
from datacarbu_collector.source import SourceError

SETTINGS = Settings(dsn="unused", max_attempts=4, backoff_s=2)

XML = """<?xml version="1.0" encoding="UTF-8"?>
<pdv_liste>
  <pdv id="83000001" latitude="4310000" longitude="590000" cp="83000" pop="R">
    <adresse>1 rue A</adresse>
    <fermeture type="temporaire" debut="2026-12-10 08:00:00" fin="2026-12-20 18:00:00"/>
  </pdv>
  <pdv id="83000002" cp="83000" pop="R">
    <fermeture type="definitive" debut="2026-11-01 00:00:00" fin=""/>
    <fermeture type="definitive" debut="2026-11-01 00:00:00" fin=""/>
  </pdv>
  <pdv id="83000003" cp="83000" pop="A"><adresse>sans fermeture</adresse></pdv>
</pdv_liste>""".encode()


def test_parses_closures_of_both_types_and_dedupes():
    closures, stats = parse_closures(XML)
    assert (stats.stations, stats.received, stats.invalid) == (3, 3, 0)
    assert len(closures) == 2                              # the duplicated closure counts once
    temp = next(c for c in closures if c.kind == "T")
    assert temp.station_id == 83000001 and temp.start == datetime(2026, 12, 10, 8) and temp.end == datetime(2026, 12, 20, 18)
    assert next(c for c in closures if c.kind == "D").end is None


def test_unusable_closures_are_counted_not_fatal():
    xml = b"""<pdv_liste>
      <pdv id="1"><fermeture type="bizarre" debut="2026-12-10 08:00:00"/>
                  <fermeture type="temporaire" debut="pas une date"/>
                  <fermeture type="temporaire" debut="2026-12-10 08:00:00" fin="2026-12-01 08:00:00"/>
                  <fermeture type="temporaire"/>
                  <fermeture type="temporary" debut="2026-12-10 08:00:00"/></pdv>
      <pdv id="x"><fermeture type="definitive" debut="2026-12-10 08:00:00"/></pdv>
    </pdv_liste>"""
    closures, stats = parse_closures(xml)
    assert [c.kind for c in closures] == ["T"] and stats.received == 6 and stats.invalid == 5


def test_invalid_or_hostile_xml_is_refused():
    with pytest.raises(ValueError):
        parse_closures(b"<pdv_liste><pdv")
    with pytest.raises(ValueError):
        parse_closures(b'<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa">]><pdv_liste/>')


def zipped(content=XML, name="PrixCarburants_quotidien.xml"):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr(name, content)
    return buf.getvalue()


class Resp(io.BytesIO):
    status = 200
    headers = {}

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def read(self, n=-1):
        return super().read(n)


def scripted(*steps):
    calls = []

    def opener(request, timeout):
        calls.append(request)
        step = steps[len(calls) - 1]
        if isinstance(step, Exception):
            raise step
        return step
    opener.calls = calls
    return opener


def test_fetch_unzips_and_returns_xml():
    body, status, url = fetch_daily_file(SETTINGS, opener=scripted(Resp(zipped())), sleep=lambda s: None)
    assert body == XML and status == 200 and url.startswith("https://")


def test_fetch_accepts_plain_xml():
    assert fetch_daily_file(SETTINGS, opener=scripted(Resp(XML)), sleep=lambda s: None)[0] == XML


def test_fetch_retries_truncated_zip_and_network_errors():
    waits = []
    opener = scripted(urllib.error.URLError("down"), Resp(zipped()[:50] + b"PK\x03\x04"), Resp(zipped()))
    assert fetch_daily_file(SETTINGS, opener=opener, sleep=waits.append)[0] == XML
    assert waits == [2, 4]


def test_fetch_404_not_retried_and_gives_up_after_attempts():
    err = urllib.error.HTTPError("u", 404, "x", Message(), None)
    opener = scripted(err)
    with pytest.raises(SourceError) as exc:
        fetch_daily_file(SETTINGS, opener=opener, sleep=lambda s: None)
    assert exc.value.http_status == 404 and len(opener.calls) == 1
    unavailable = [urllib.error.HTTPError("u", 503, "x", Message(), None)] * 4
    with pytest.raises(SourceError, match="4 attempts"):
        fetch_daily_file(SETTINGS, opener=scripted(*unavailable), sleep=lambda s: None)


def test_url_must_be_https(monkeypatch):
    monkeypatch.setenv("DATACARBU_FERMETURES_URL", "http://example.test/x")
    with pytest.raises(ConfigError):
        closures_url()


# Excerpt in the format of the real daily file (PrixCarburants_quotidien_20261215.xml, checked on 2026-12-16):
# type is a letter, dates are ISO with a "T", fin="" when no end is announced, ISO-8859-1, and a station
# can appear in two <pdv> nodes.
REAL_FORMAT = """<?xml version="1.0" encoding="ISO-8859-1" standalone="yes"?>
<pdv_liste>
  <pdv id="1200004" latitude="" longitude="" cp="01200" pop="R">
    <adresse>79 RUE DE LA REPUBLIQUE</adresse>
    <ville>BELLEGARDE</ville>
    <services/>
    <fermeture type="T" debut="2009-02-01T00:00:00" fin=""/>
  </pdv>
  <pdv id="1200004" latitude="" longitude="" cp="01200" pop="R">
    <rupture id="6" nom="SP98" debut="2024-04-12T08:49:49" fin="" type="definitive"/>
    <fermeture type="T" debut="2009-02-01T00:00:00" fin=""/>
  </pdv>
  <pdv id="1210001" latitude="4625389" longitude="611817" cp="01210" pop="R">
    <fermeture type="T" debut="2025-10-08T00:00:00" fin="2026-12-31T00:00:00"/>
    <fermeture type="D" debut="2023-09-22T00:00:00" fin=""/>
  </pdv>
</pdv_liste>""".encode("iso-8859-1")


def test_parses_the_real_file_format():
    closures, stats = parse_closures(REAL_FORMAT)
    assert (stats.stations, stats.received, stats.invalid) == (3, 4, 0)
    assert len(closures) == 3                              # the same closure in two <pdv> counts once
    assert sorted((c.station_id, c.kind) for c in closures) == [(1200004, "T"), (1210001, "D"), (1210001, "T")]
    temp = next(c for c in closures if c.station_id == 1210001 and c.kind == "T")
    assert temp.start == datetime(2025, 10, 8) and temp.end == datetime(2026, 12, 31)
    assert next(c for c in closures if c.station_id == 1200004).end is None
