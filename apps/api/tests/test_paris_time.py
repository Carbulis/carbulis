"""Dates de la base lues comme heure de Paris, quel que soit le fuseau du processus (sans base)."""
import time
from datetime import timedelta

import pytest

from app.paris_time import parse_paris_timestamp


def test_winter_and_summer_offsets():
    assert parse_paris_timestamp("2025-01-08 00:00:00", None).isoformat() == "2025-01-08T00:00:00+01:00"
    assert parse_paris_timestamp("2025-10-08 00:00:00", None).isoformat() == "2025-10-08T00:00:00+02:00"


def test_fraction_and_null():
    assert parse_paris_timestamp("2025-10-08 09:30:15.250000", None).microsecond == 250000
    assert parse_paris_timestamp(None, None) is None


def test_unknown_format_gives_none():
    assert parse_paris_timestamp("infinity", None) is None


@pytest.mark.parametrize("tz", ["UTC", "America/New_York", "Europe/Paris"])
def test_independent_of_process_timezone(tz, monkeypatch):
    monkeypatch.setenv("TZ", tz)
    time.tzset()
    try:
        got = parse_paris_timestamp("2025-10-08 00:00:00", None)
        assert got.utcoffset() == timedelta(hours=2)
    finally:
        monkeypatch.undo()
        time.tzset()
