"""
Compatibility wrapper: makes psycopg2 easy to use with dict-cursor interface.
throughout all routes without rewriting every query.
"""
import psycopg2
import psycopg2.extras
from core.database import _get_dsn


class PgCursorResult:
    def __init__(self, cur):
        self._cur = cur

    def fetchall(self):
        try:
            rows = self._cur.fetchall()
            return [dict(r) for r in rows] if rows else []
        except psycopg2.ProgrammingError:
            return []

    def fetchone(self):
        try:
            row = self._cur.fetchone()
            return dict(row) if row else None
        except psycopg2.ProgrammingError:
            return None

    @property
    def rowcount(self):
        return self._cur.rowcount

    def __iter__(self):
        return iter(self.fetchall())


class PgCursorProxy:
    def __init__(self, raw_cur):
        self._cur      = raw_cur
        self.lastrowid = None
        self.rowcount  = 0

    def execute(self, sql, params=None):
        # Auto-add RETURNING id to INSERT if missing
        sql_upper = sql.strip().upper()
        if sql_upper.startswith('INSERT') and 'RETURNING' not in sql_upper:
            sql = sql.rstrip().rstrip(';') + ' RETURNING id'

        if params:
            self._cur.execute(sql, params)
        else:
            self._cur.execute(sql)

        self.rowcount = self._cur.rowcount

        if sql.strip().upper().startswith('INSERT') and 'RETURNING' in sql.upper():
            row = self._cur.fetchone()
            self.lastrowid = dict(row)['id'] if row else None

        return PgCursorResult(self._cur)


class PgConn:
    def __init__(self):
        self._conn = psycopg2.connect(_get_dsn())
        self._conn.autocommit = False
        self._cur  = self._conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)

    def execute(self, sql, params=None):
        if params:
            self._cur.execute(sql, params)
        else:
            self._cur.execute(sql)
        return PgCursorResult(self._cur)

    def cursor(self):
        return PgCursorProxy(self._cur)

    def commit(self):
        self._conn.commit()

    def close(self):
        try:
            self._conn.close()
        except Exception:
            pass


def get_pgconn():
    return PgConn()
