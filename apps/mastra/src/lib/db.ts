import pg from "pg";

/** Minimal read-only access used by the tools; replaced by a fake in tests. */
export interface ReadOnlyDb {
  query<T extends Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

/** Statement timeout applied to every agent query (milliseconds). */
export const STATEMENT_TIMEOUT_MS = 5000;

// TIMESTAMP (1114) and DATE (1082) columns hold Paris wall-clock values: keep them as
// strings, converted with paris-time.ts, instead of letting pg read them in the server's zone.
pg.types.setTypeParser(1114, (value) => value);
pg.types.setTypeParser(1082, (value) => value);

let pool: pg.Pool | undefined;

/**
 * Connects with the read-only account (INV-3). The connection string comes from
 * the environment variable MASTRA_DATABASE_URL_LECTURE, set in Coolify only.
 * Every query runs inside a READ ONLY transaction with a statement timeout.
 */
export function createPgReadOnlyDb(connectionString = process.env.MASTRA_DATABASE_URL_LECTURE): ReadOnlyDb {
  if (!connectionString) {
    throw new Error("Variable MASTRA_DATABASE_URL_LECTURE absente : compte en lecture seule non configuré.");
  }
  pool ??= new pg.Pool({ connectionString, max: 3 });
  const activePool = pool;
  return {
    async query<T extends Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const client = await activePool.connect();
      try {
        await client.query("BEGIN READ ONLY");
        await client.query(`SET LOCAL statement_timeout = ${STATEMENT_TIMEOUT_MS}`);
        await client.query("SET LOCAL search_path TO datacarbu");
        const result = await client.query<T>(sql, params);
        await client.query("COMMIT");
        return result.rows;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

let defaultDb: ReadOnlyDb | undefined;

/** Lazily created so that importing the tools never requires a database. */
export function getDefaultDb(): ReadOnlyDb {
  defaultDb ??= createPgReadOnlyDb();
  return defaultDb;
}

/** PostgreSQL error code for "relation does not exist". */
export function isUndefinedTable(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "42P01";
}
