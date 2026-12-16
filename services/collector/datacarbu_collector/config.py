"""Settings and constants. Secrets come from the environment only, never from the code."""
import os
from dataclasses import dataclass

# Journal label (column collecte_api.source) and public open-data API (no key required).
SOURCE_CODE = "MINEFI_INSTANT"
ODS_BASE = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets"
DATASET = "prix-des-carburants-en-france-flux-instantane-v2"

# API field prefix -> fuel label in the `carburant` table (matched case-insensitively).
FUEL_FIELDS = {
    "gazole": "Gazole",
    "e10": "E10",
    "sp95": "SP95",
    "sp98": "SP98",
    "e85": "E85",
    "gplc": "GPLc",
}

# Price bounds of the data dictionary: a price <= 0 or > 5 EUR/L is flagged as an anomaly.
MAX_PLAUSIBLE_PRICE = 5


class ConfigError(Exception):
    """A required setting is missing."""


@dataclass(frozen=True)
class Settings:
    dsn: str
    timeout_s: float = 120.0       # one HTTP attempt, whole download included
    max_attempts: int = 4          # first try + 3 retries
    backoff_s: float = 2.0         # wait 2 s, 4 s, 8 s between attempts
    min_records: int = 1000        # France has about 10 000 stations: fewer means a broken answer

    @classmethod
    def from_env(cls) -> "Settings":
        dsn = os.environ.get("DATACARBU_DSN")
        if not dsn:
            raise ConfigError("DATACARBU_DSN is not set (connection string of the collector account)")
        return cls(dsn=dsn)
