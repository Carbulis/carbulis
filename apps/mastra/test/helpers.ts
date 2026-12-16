import type { ReadOnlyDb } from "../src/lib/db.js";
import type { FetchLike } from "../src/lib/http.js";

export function fakeDb(rows: Record<string, unknown>[] | Error) {
  const calls: { sql: string; params?: unknown[] }[] = [];
  const db: ReadOnlyDb = {
    async query<T extends Record<string, unknown>>(sql: string, params?: unknown[]) {
      calls.push({ sql, params });
      if (rows instanceof Error) throw rows;
      return rows as T[];
    },
  };
  return { db, calls };
}

export function fakeFetch(body: unknown, status = 200) {
  const urls: string[] = [];
  const fetchFn: FetchLike = async (url) => {
    urls.push(url);
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { fetchFn, urls };
}
