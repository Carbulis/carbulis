import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { getDefaultDb, isUndefinedTable, type ReadOnlyDb } from "../lib/db.js";
import { FUELS } from "../lib/http.js";

/**
 * Expected contract of the forecast table filled by the daily job (task of Manelle).
 * PROPOSAL, to be aligned with the migration that creates it:
 *   prevision(code_departement, carburant_id, date_cible DATE, prix_prevu NUMERIC(5,3),
 *             date_calcul TIMESTAMPTZ, mae_modele NUMERIC, mae_reference NUMERIC)
 * mae_reference is the error of the naive baseline (OKR-3, US8).
 */
export const FORECAST_SQL = `
SELECT p.code_departement, cb.libelle AS carburant, p.date_cible,
       p.prix_prevu::float8 AS prix_prevu, p.date_calcul,
       p.mae_modele::float8 AS mae_modele, p.mae_reference::float8 AS mae_reference
FROM prevision p
JOIN carburant cb USING (carburant_id)
WHERE p.code_departement = $1
  AND lower(cb.libelle) = lower($2)
  AND p.date_calcul = (SELECT max(date_calcul) FROM prevision WHERE code_departement = $1)
ORDER BY p.date_cible
LIMIT 7
`;

export const readForecastsInput = z.object({
  codeDepartement: z.string().regex(/^([0-9]{2}|2[AB]|97[1-6])$/).describe("Code du département, ex. 83, 2A, 974."),
  carburant: z.enum(FUELS),
});

export const readForecastsOutput = z.object({
  disponible: z.boolean().describe("Faux si aucune prévision n'est encore calculée."),
  codeDepartement: z.string(),
  carburant: z.enum(FUELS),
  dateCalcul: z.string().nullable(),
  batLaReference: z.boolean().nullable().describe("Vrai si le modèle fait mieux que la référence naïve."),
  utilisableEnAlerte: z.boolean().describe("INV-5 : faux si le modèle ne bat pas la référence naïve."),
  avertissement: z.string().nullable(),
  points: z.array(z.object({ date: z.string(), prixPrevuEuroLitre: z.number() })),
});

export type ReadForecastsOutput = z.infer<typeof readForecastsOutput>;

type Row = {
  date_cible: Date | string;
  prix_prevu: number;
  date_calcul: Date | string;
  mae_modele: number | null;
  mae_reference: number | null;
};

const toDay = (d: Date | string) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));

export async function readForecasts(
  input: z.infer<typeof readForecastsInput>,
  db: ReadOnlyDb,
): Promise<ReadForecastsOutput> {
  const empty = {
    codeDepartement: input.codeDepartement,
    carburant: input.carburant,
    dateCalcul: null,
    batLaReference: null,
    utilisableEnAlerte: false,
    points: [],
  };
  let rows: Row[];
  try {
    rows = await db.query<Row>(FORECAST_SQL, [input.codeDepartement, input.carburant]);
  } catch (error) {
    if (isUndefinedTable(error)) {
      return { ...empty, disponible: false, avertissement: "Les prévisions ne sont pas encore calculées sur la plateforme." };
    }
    throw error;
  }
  const first = rows[0];
  if (!first) {
    return { ...empty, disponible: false, avertissement: "Aucune prévision pour ce département et ce carburant." };
  }
  const beats =
    first.mae_modele === null || first.mae_reference === null ? null : Number(first.mae_modele) < Number(first.mae_reference);
  return {
    disponible: true,
    codeDepartement: input.codeDepartement,
    carburant: input.carburant,
    dateCalcul: new Date(first.date_calcul).toISOString(),
    batLaReference: beats,
    utilisableEnAlerte: beats === true,
    avertissement:
      beats === true
        ? null
        : "Le modèle ne fait pas mieux que la référence naïve : la prévision est indicative et ne doit pas servir d'alerte (INV-5).",
    points: rows.map((r) => ({ date: toDay(r.date_cible), prixPrevuEuroLitre: Number(r.prix_prevu) })),
  };
}

export function createReadForecastsTool(getDb: () => ReadOnlyDb = getDefaultDb) {
  return createTool({
    id: "read-forecasts",
    description:
      "Lit la dernière prévision du prix moyen à 7 jours pour un département et un carburant. " +
      "Indique si le modèle bat la référence naïve ; sinon la prévision est seulement indicative et ne doit jamais " +
      "justifier une alerte (INV-5). Ne calcule aucune prévision.",
    inputSchema: readForecastsInput,
    outputSchema: readForecastsOutput,
    execute: async (input) => readForecasts(input, getDb()),
  });
}

export const readForecastsTool = createReadForecastsTool();
