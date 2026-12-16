"""HTTP client for the open-data price API: timeout, retries with backoff, sanity checks."""
import gzip
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass

from .config import DATASET, FUEL_FIELDS, ODS_BASE, Settings

USER_AGENT = "datacarbu-collector/1.0"
RETRY_STATUSES = {429, 500, 502, 503, 504}
MAX_RETRY_AFTER_S = 60


class SourceError(Exception):
    """The API could not give a usable answer, even after retries."""

    def __init__(self, message: str, http_status: int | None = None):
        super().__init__(message)
        self.http_status = http_status


@dataclass(frozen=True)
class FetchResult:
    records: list
    http_status: int
    url: str


def build_url() -> str:
    """Full export, restricted to the fields we use. Dates are asked in Paris time."""
    select = "id," + ",".join(f"{key}_prix,{key}_maj" for key in FUEL_FIELDS)
    query = urllib.parse.urlencode({"select": select, "timezone": "Europe/Paris"})
    return f"{ODS_BASE}/{DATASET}/exports/json?{query}"


def _retry_delay(settings: Settings, attempt: int, retry_after: str | None) -> float:
    if retry_after and retry_after.isdigit():
        return min(int(retry_after), MAX_RETRY_AFTER_S)
    return settings.backoff_s * (2 ** (attempt - 1))


def _read_json(response) -> list:
    body = response.read()
    if response.headers.get("Content-Encoding", "").lower() == "gzip":
        body = gzip.decompress(body)
    return json.loads(body)


def fetch_stations(settings: Settings, *, opener=urllib.request.urlopen, sleep=time.sleep) -> FetchResult:
    """Download all stations. Retries network errors, timeouts, truncated bodies, HTTP 429 and 5xx."""
    url = build_url()
    request = urllib.request.Request(
        url, headers={"Accept": "application/json", "Accept-Encoding": "gzip", "User-Agent": USER_AGENT}
    )
    last_error = "no attempt made"
    last_status = None
    for attempt in range(1, settings.max_attempts + 1):
        retry_after = None
        try:
            with opener(request, timeout=settings.timeout_s) as response:
                status = response.status
                data = _read_json(response)
        except urllib.error.HTTPError as exc:
            last_status = exc.code
            last_error = f"HTTP {exc.code}"
            retry_after = exc.headers.get("Retry-After") if exc.headers else None
            if exc.code not in RETRY_STATUSES:
                raise SourceError(f"The price API answered {last_error}", exc.code) from exc
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, ValueError, EOFError) as exc:
            # ValueError covers truncated or invalid JSON, OSError covers a corrupt gzip stream.
            last_error = f"{type(exc).__name__}: {exc}"[:200]
        else:
            if not isinstance(data, list):
                raise SourceError("Unexpected answer from the price API (a list of stations was expected)", status)
            if len(data) < settings.min_records:
                raise SourceError(
                    f"The price API returned only {len(data)} stations (at least {settings.min_records} expected)",
                    status,
                )
            return FetchResult(records=data, http_status=status, url=url)
        if attempt < settings.max_attempts:
            sleep(_retry_delay(settings, attempt, retry_after))
    raise SourceError(f"The price API stayed unavailable after {settings.max_attempts} attempts ({last_error})", last_status)
