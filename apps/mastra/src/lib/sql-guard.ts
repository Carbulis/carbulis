/**
 * Defence-in-depth check for SQL written by an agent (INV-3).
 * The real barrier is the read-only database role (datacarbu_lecture) and a
 * READ ONLY transaction; this guard rejects obvious misuse before reaching the DB
 * and always caps the number of returned rows.
 */

export const MAX_ROWS = 200;

const FORBIDDEN = [
  "insert", "update", "delete", "merge", "upsert", "drop", "alter", "create", "truncate",
  "grant", "revoke", "comment", "copy", "vacuum", "analyze", "reindex", "cluster",
  "refresh", "lock", "call", "do", "execute", "prepare", "deallocate", "listen", "notify",
  "set", "reset", "begin", "commit", "rollback", "savepoint", "into",
  "pg_sleep", "pg_read_file", "pg_read_binary_file", "pg_ls_dir", "lo_import", "lo_export",
  "dblink", "pg_terminate_backend", "pg_cancel_backend", "set_config",
];

export class SqlGuardError extends Error {}

/** Removes comments and string literals so keywords inside them are ignored. */
function stripLiteralsAndComments(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\$([A-Za-z_]*)\$[\s\S]*?\$\1\$/g, " '' ")
    .replace(/'(?:[^']|'')*'/g, " '' ")
    .replace(/"(?:[^"]|"")*"/g, ' "x" ');
}

/**
 * Validates a single SELECT / WITH statement and returns it wrapped with a row limit.
 * Throws SqlGuardError with a French message the agent can show or act on.
 */
export function guardReadOnlySql(sql: string, maxRows: number = MAX_ROWS): string {
  const trimmed = sql.trim().replace(/;+\s*$/, "");
  if (trimmed.length === 0) throw new SqlGuardError("Requête vide.");
  if (trimmed.length > 5000) throw new SqlGuardError("Requête trop longue (5 000 caractères maximum).");

  const cleaned = stripLiteralsAndComments(trimmed).toLowerCase();
  if (cleaned.includes(";")) throw new SqlGuardError("Une seule instruction est autorisée.");
  if (!/^\s*(select|with)\b/.test(cleaned)) {
    throw new SqlGuardError("Seules les requêtes SELECT (ou WITH ... SELECT) sont autorisées.");
  }
  for (const word of FORBIDDEN) {
    if (new RegExp(`\\b${word}\\b`).test(cleaned)) {
      throw new SqlGuardError(`Mot-clé interdit en lecture seule : ${word.toUpperCase()}.`);
    }
  }
  const limit = Math.max(1, Math.min(Math.floor(maxRows), MAX_ROWS));
  return `SELECT * FROM (\n${trimmed}\n) AS agent_query LIMIT ${limit}`;
}
