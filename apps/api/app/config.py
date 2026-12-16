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
        return cls(dsn=dsn, api_keys=keys, cors_origins=origins)
