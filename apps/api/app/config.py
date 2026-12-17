"""Réglages lus dans l'environnement. Aucun secret dans le code."""
import os
from dataclasses import dataclass


class ConfigError(Exception):
    """Un réglage obligatoire manque."""


@dataclass(frozen=True)
class Settings:
    dsn: str                              # compte datacarbu_lecture : SELECT seulement
    api_keys: dict[str, str]              # empreinte SHA-256 de la clé -> nom du client
    cors_origins: list[str]
    mastra_url: str | None = None         # serveur Mastra interne ; sans lui, les routes /v1/agent et /v1/rapports répondent 503
    mastra_token: str | None = None       # MASTRA_INTERNAL_TOKEN (32 caractères au moins)
    agent_per_minute: int = 10            # AGENT_RATE_PER_MINUTE : questions à l'agent IA par client et par minute
    agent_per_day: int = 200              # AGENT_RATE_PER_DAY : idem par 24 h

    @classmethod
    def from_env(cls) -> "Settings":
        dsn = os.environ.get("DATACARBU_API_DSN")
        if not dsn:
            raise ConfigError("DATACARBU_API_DSN n'est pas défini (compte datacarbu_lecture)")
        keys: dict[str, str] = {}
        for item in filter(None, (x.strip() for x in os.environ.get("API_KEYS", "").split(","))):
            name, sep, digest = item.partition(":")
            if not sep or len(digest) != 64:
                raise ConfigError("API_KEYS : format attendu « client:empreinte_sha256 », séparés par des virgules")
            keys[digest.lower()] = name
        origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
        mastra_url = os.environ.get("MASTRA_URL") or None
        mastra_token = os.environ.get("MASTRA_INTERNAL_TOKEN") or None
        if bool(mastra_url) != bool(mastra_token):
            raise ConfigError("MASTRA_URL et MASTRA_INTERNAL_TOKEN vont ensemble : définir les deux ou aucun")
        if mastra_token and len(mastra_token) < 32:
            raise ConfigError("MASTRA_INTERNAL_TOKEN trop court (32 caractères au moins)")
        per_minute = _positive_int("AGENT_RATE_PER_MINUTE", 10)
        per_day = _positive_int("AGENT_RATE_PER_DAY", 200)
        return cls(dsn=dsn, api_keys=keys, cors_origins=origins, mastra_url=mastra_url, mastra_token=mastra_token,
                   agent_per_minute=per_minute, agent_per_day=per_day)


def _positive_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        value = int(raw)
    except ValueError:
        raise ConfigError(f"{name} doit être un entier strictement positif") from None
    if value < 1:
        raise ConfigError(f"{name} doit être un entier strictement positif")
    return value
