"""Dates sans fuseau de la base = heure de Paris (le collecteur les écrit ainsi).

psycopg2 les rend naïves : une fois sérialisées en JSON, rien n'indique leur fuseau, et un client peut les lire en UTC.
Ce convertisseur y attache le fuseau Europe/Paris (changement d'heure compris), donc l'API renvoie
« 2025-10-08T00:00:00+02:00 », identique quel que soit le fuseau du conteneur.
"""
from datetime import datetime
from zoneinfo import ZoneInfo

from psycopg2.extensions import new_type

PARIS = ZoneInfo("Europe/Paris")
TIMESTAMP_OID = 1114            # TIMESTAMP WITHOUT TIME ZONE


def parse_paris_timestamp(value, _cursor):
    if value is None:
        return None
    try:
        return datetime.fromisoformat(value).replace(tzinfo=PARIS)
    except ValueError:                                   # +/-infinity, or a format we do not know: never invent a date
        return None


PARIS_TIMESTAMP = new_type((TIMESTAMP_OID,), "TIMESTAMP_PARIS", parse_paris_timestamp)
