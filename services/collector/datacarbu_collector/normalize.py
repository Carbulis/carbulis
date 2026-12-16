"""Turns raw API records into price readings. Never raises on bad data: it counts it."""
import math
from dataclasses import dataclass, field
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from .config import FUEL_FIELDS, MAX_PLAUSIBLE_PRICE

MIN_YEAR, MAX_YEAR = 2000, 2100
PRICE_STEP = Decimal("0.001")        # column prix_euro_litre is NUMERIC(5,3)
PRICE_LIMIT = Decimal("100")         # does not fit NUMERIC(5,3) from here


@dataclass(frozen=True)
class Reading:
    station_id: int
    fuel_id: int
    published_at: datetime           # naive, Paris time (the API is asked with timezone=Europe/Paris)
    price: Decimal
    is_anomaly: bool


@dataclass
class ExtractionStats:
    received: int = 0                # price fields present in the answer, valid or not
    invalid: int = 0                 # unusable value, date or station identifier
    unmapped_fuels: set = field(default_factory=set)   # fuels absent from the `carburant` table


def _parse_price(raw) -> Decimal | None:
    if isinstance(raw, bool):
        return None
    try:
        value = Decimal(str(raw))
    except (InvalidOperation, ValueError):
        return None
    if not value.is_finite() or abs(value) >= PRICE_LIMIT:
        return None
    return value.quantize(PRICE_STEP, rounding=ROUND_HALF_UP)


def _parse_date(raw) -> datetime | None:
    if not isinstance(raw, str):
        return None
    try:
        parsed = datetime.fromisoformat(raw.strip())
    except ValueError:
        return None
    if not MIN_YEAR <= parsed.year <= MAX_YEAR:
        return None
    return parsed.replace(tzinfo=None)     # keep the local (Paris) wall-clock time, as in the history


def _parse_station_id(raw) -> int | None:
    if isinstance(raw, bool):
        return None
    try:
        if isinstance(raw, float):
            if not math.isfinite(raw) or raw != int(raw):
                return None
        value = int(raw)
    except (TypeError, ValueError):
        return None
    return value if value > 0 else None


def extract_readings(records, fuel_ids: dict[str, int]) -> tuple[list[Reading], ExtractionStats]:
    """fuel_ids maps an API fuel key ('gazole', 'e10', ...) to carburant_id."""
    readings: list[Reading] = []
    stats = ExtractionStats()
    stats.unmapped_fuels = {key for key in FUEL_FIELDS if key not in fuel_ids}
    for record in records:
        if not isinstance(record, dict):
            stats.invalid += 1
            continue
        station_id = _parse_station_id(record.get("id"))
        for key in FUEL_FIELDS:
            raw_price, raw_date = record.get(f"{key}_prix"), record.get(f"{key}_maj")
            if raw_price is None and raw_date is None:
                continue                                  # this station does not sell this fuel
            stats.received += 1
            if key in stats.unmapped_fuels:
                stats.invalid += 1
                continue
            price, published_at = _parse_price(raw_price), _parse_date(raw_date)
            if station_id is None or price is None or published_at is None:
                stats.invalid += 1
                continue
            is_anomaly = price <= 0 or price > MAX_PLAUSIBLE_PRICE
            readings.append(Reading(station_id, fuel_ids[key], published_at, price, is_anomaly))
    return readings, stats
