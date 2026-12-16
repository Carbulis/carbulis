"""Appels de l'API vers le serveur Mastra interne (jamais depuis le navigateur).

Le jeton MASTRA_INTERNAL_TOKEN ne quitte jamais ce module : ni dans les réponses, ni dans les messages d'erreur.
Bibliothèque standard seulement (aucune dépendance de plus).
"""
import json
import urllib.error
import urllib.parse
import urllib.request

MAX_RESPONSE_BYTES = 1_000_000


class MastraUnavailable(Exception):
    """Serveur Mastra injoignable, trop lent ou en erreur : le détail reste dans les journaux, pas chez le client."""


class MastraRejected(Exception):
    """Mastra a refusé la demande (400 ou 404) : le message est celui de Mastra, sans secret."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status, self.message = status, message


class MastraClient:
    def __init__(self, base_url: str, token: str, *, timeout_s: float = 90, opener=urllib.request.urlopen):
        self._base = base_url.rstrip("/")
        self._token = token
        self._timeout = timeout_s
        self._open = opener

    def post(self, path: str, payload: dict) -> dict:
        request = urllib.request.Request(
            self._base + path, data=json.dumps(payload).encode(), method="POST",
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {self._token}"})
        try:
            with self._open(request, timeout=self._timeout) as response:
                return json.loads(response.read(MAX_RESPONSE_BYTES + 1)[:MAX_RESPONSE_BYTES])
        except urllib.error.HTTPError as exc:
            if exc.code in (400, 404):
                try:
                    message = str(json.loads(exc.read(10_000)).get("error", "Demande refusée."))
                except (ValueError, AttributeError):
                    message = "Demande refusée."
                raise MastraRejected(exc.code, message) from None
            raise MastraUnavailable(f"HTTP {exc.code}") from None
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
            raise MastraUnavailable(type(exc).__name__) from None


def quote_run_id(run_id: str) -> str:
    return urllib.parse.quote(run_id, safe="")
