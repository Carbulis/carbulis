from datetime import datetime
from decimal import Decimal

from datacarbu_collector.normalize import extract_readings

FUELS = {"gazole": 1, "e10": 2, "sp95": 3, "sp98": 4, "e85": 5, "gplc": 6}


def test_valid_record_is_converted_to_naive_paris_time():
    rec = {"id": 83500001, "gazole_prix": 1.789, "gazole_maj": "2026-12-16T08:30:00+01:00"}
    readings, stats = extract_readings([rec], FUELS)
    assert len(readings) == 1 and stats.invalid == 0 and stats.received == 1
    r = readings[0]
    assert (r.station_id, r.fuel_id) == (83500001, 1)
    assert r.published_at == datetime(2026, 12, 16, 8, 30) and r.published_at.tzinfo is None
    assert r.price == Decimal("1.789") and r.is_anomaly is False


def test_station_without_a_fuel_is_not_counted():
    readings, stats = extract_readings([{"id": 1, "e10_prix": None, "e10_maj": None}], FUELS)
    assert readings == [] and stats.received == 0 and stats.invalid == 0


def test_price_is_rounded_to_three_decimals():
    rec = {"id": 1, "e10_prix": 1.8495, "e10_maj": "2026-12-16T08:30:00+01:00"}
    assert extract_readings([rec], FUELS)[0][0].price == Decimal("1.850")


def test_out_of_range_price_is_an_anomaly_but_kept():
    rec = {"id": 1, "e10_prix": 7.5, "e10_maj": "2026-12-16T08:30:00+01:00",
           "sp95_prix": 0, "sp95_maj": "2026-12-16T08:30:00+01:00"}
    readings, _ = extract_readings([rec], FUELS)
    assert [r.is_anomaly for r in readings] == [True, True]


def test_unusable_values_are_counted_and_do_not_block_others():
    good = {"id": 2, "gazole_prix": 1.7, "gazole_maj": "2026-12-16T08:30:00+01:00"}
    bad = [
        {"id": 1, "gazole_prix": "abc", "gazole_maj": "2026-12-16T08:30:00+01:00"},
        {"id": 1, "gazole_prix": 1.7, "gazole_maj": "pas une date"},
        {"id": 1, "gazole_prix": 1234, "gazole_maj": "2026-12-16T08:30:00+01:00"},
        {"id": None, "gazole_prix": 1.7, "gazole_maj": "2026-12-16T08:30:00+01:00"},
        {"id": 1, "gazole_prix": 1.7, "gazole_maj": None},
        "not a dict",
    ]
    readings, stats = extract_readings(bad + [good], FUELS)
    assert [r.station_id for r in readings] == [2]
    assert stats.invalid == 6 and stats.received == 6


def test_fuel_missing_from_reference_table_is_reported():
    rec = {"id": 1, "e85_prix": 0.9, "e85_maj": "2026-12-16T08:30:00+01:00"}
    readings, stats = extract_readings([rec], {k: v for k, v in FUELS.items() if k != "e85"})
    assert readings == [] and stats.unmapped_fuels == {"e85"} and stats.invalid == 1
