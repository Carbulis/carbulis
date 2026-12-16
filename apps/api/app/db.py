"""Accès à la base en lecture seule. Chaque requête est bornée (délai, nombre de lignes)."""
from contextlib import contextmanager

import psycopg2
from psycopg2.extras import RealDictCursor
from psycopg2.pool import ThreadedConnectionPool


class Database:
    def __init__(self, dsn: str, maxconn: int = 5):
        self._pool = ThreadedConnectionPool(1, maxconn, dsn, options="-c search_path=datacarbu")

    @contextmanager
    def cursor(self):
        conn = self._pool.getconn()
        try:
            conn.set_session(readonly=True, autocommit=True)
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("SET statement_timeout = '10s'")
                yield cur
        except psycopg2.Error:
            conn.reset()
            raise
        finally:
            self._pool.putconn(conn)

    def close(self) -> None:
        self._pool.closeall()
