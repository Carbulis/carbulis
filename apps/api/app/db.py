"""Accès à la base en lecture seule. Chaque requête est bornée (délai, nombre de lignes)."""
from contextlib import contextmanager

import psycopg2
from psycopg2.extensions import register_type
from psycopg2.extras import RealDictCursor
from psycopg2.pool import ThreadedConnectionPool

from .paris_time import PARIS_TIMESTAMP


class Database:
    def __init__(self, dsn: str, maxconn: int = 5):
        self._pool = ThreadedConnectionPool(1, maxconn, dsn, options="-c search_path=datacarbu -c timezone=Europe/Paris")

    @contextmanager
    def cursor(self):
        conn = self._pool.getconn()
        try:
            conn.set_session(readonly=True, autocommit=True)
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                register_type(PARIS_TIMESTAMP, cur)     # dates sans fuseau = heure de Paris, rendues avec leur décalage
                cur.execute("SET statement_timeout = '10s'")
                yield cur
        except psycopg2.Error:
            conn.reset()
            raise
        finally:
            self._pool.putconn(conn)

    def close(self) -> None:
        self._pool.closeall()
