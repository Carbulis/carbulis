import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { getDefaultDb, type ReadOnlyDb } from "../lib/db.js";
import { guardReadOnlySql, MAX_ROWS, SqlGuardError } from "../lib/sql-guard.js";

export const runReadOnlySqlInput = z.object({
  sql: z.string().min(1).describe("Une seule requête SELECT ou WITH ... SELECT sur le schéma datacarbu."),
  maxRows: z.number().int().min(1).max(MAX_ROWS).default(50).describe("Nombre maximal de lignes renvoyées."),
});

export const runReadOnlySqlOutput = z.object({
  ok: z.boolean(),
  rowCount: z.number().int(),
  truncated: z.boolean().describe("Vrai si la limite de lignes a été atteinte."),
  rows: z.array(z.record(z.string(), z.unknown())),
  error: z.string().optional(),
});

export type RunReadOnlySqlInput = z.infer<typeof runReadOnlySqlInput>;
export type RunReadOnlySqlOutput = z.infer<typeof runReadOnlySqlOutput>;

export async function runReadOnlySql(input: RunReadOnlySqlInput, db: ReadOnlyDb): Promise<RunReadOnlySqlOutput> {
  const maxRows = input.maxRows ?? 50;
  let guarded: string;
  try {
    guarded = guardReadOnlySql(input.sql, maxRows);
  } catch (error) {
    if (error instanceof SqlGuardError) return { ok: false, rowCount: 0, truncated: false, rows: [], error: error.message };
    throw error;
  }
  try {
    const rows = await db.query(guarded);
    return { ok: true, rowCount: rows.length, truncated: rows.length >= maxRows, rows };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, rowCount: 0, truncated: false, rows: [], error: `Erreur PostgreSQL : ${message}` };
  }
}

export function createRunReadOnlySqlTool(getDb: () => ReadOnlyDb = getDefaultDb) {
  return createTool({
    id: "run-read-only-sql",
    description:
      "Exécute une requête SQL en lecture seule sur la base Carbulis (schéma datacarbu) avec le compte datacarbu_lecture. " +
      "Une seule instruction SELECT, 200 lignes au maximum, 5 secondes au maximum. " +
      "Utiliser de préférence les vues v_prix_valide, v_dernier_prix et v_station_commune, qui excluent les prix aberrants. " +
      "À utiliser pour les questions d'analyse qu'aucun outil spécialisé ne couvre.",
    inputSchema: runReadOnlySqlInput,
    outputSchema: runReadOnlySqlOutput,
    execute: async (input) => runReadOnlySql(input, getDb()),
  });
}

export const runReadOnlySqlTool = createRunReadOnlySqlTool();
