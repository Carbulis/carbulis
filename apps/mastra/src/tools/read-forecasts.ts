import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { getDefaultDb, isUndefinedTable, type ReadOnlyDb } from "../lib/db.js";
import { FUELS } from "../lib/http.js";

/**
 * Reads the daily forecast computed by the collector (table prevision, migration 08):
 * one NATIONAL forecast per fuel, 7 days, with an 80 % interval, a trend and a confidence.
 *
 * INV-5: the table does not store the comparison with the naive baseline (OKR-3).
 * PROVISIONAL RULE, to validate with the team: only a "high" confidence forecast may
 * justify an alert; otherwise it is shown as indicative only.
 */
export const FORECAST_SQL = `
SELECT p.date_calcul, p.date_cible,
       p.prix_prevu::float8 AS prix_prevu, p.prix_bas::float8 AS prix_bas, p.prix_haut::float8 AS prix_haut,
       p.tendance, p.confiance, p.nb_jours_utilises
FROM prevision p
JOIN carburant cb USING (carburant_id)
WHERE lower(cb.libelle) = lower($1)
  AND p.date_calcul = (SELECT max(p2.date_calcul) FROM prevision p2 WHERE p2.carburant_id = cb.carburant_id)
ORDER BY p.date_cible
LIMIT 7
`;

export const readForecastsInput = z.object({
  carburant: z.enum(FUELS),
});

const TREND_LABEL = { up: "hausse", down: "baisse", flat: "stable" } as const;
const CONFIDENCE_LABEL = { high: "élevée", medium: "moyenne", low: "faible" } as const;

export const readForecastsOutput = z.object({
  disponible: z.boolean().describe("Faux si aucune prévision n'est encore calculée."),
  perimetre: z.literal("France entière"),
  carburant: z.enum(FUELS),
  dateCalcul: z.string().nullable(),
  tendance: z.enum(["hausse", "baisse", "stable"]).nullable(),
  confiance: z.enum(["élevée", "moyenne", "faible"]).nullable(),
  nbJoursUtilises: z.number().int().nullable(),
  utilisableEnAlerte: z.boolean().describe("INV-5 : vrai seulement si la confiance est élevée (règle provisoire)."),
  avertissement: z.string().nullable(),
  points: z.array(z.object({ date: z.string(), prixPrevuEuroLitre: z.number(), basEuroLitre: z.number(), hautEuroLitre: z.number() })),
});

export type ReadForecastsOutput = z.infer<typeof readForecastsOutput>;

type Row = {
  date_calcul: Date | string;
  date_cible: Date | string;
  prix_prevu: number;
  prix_bas: number;
  prix_haut: number;
  tendance: keyof typeof TREND_LABEL;
  confiance: keyof typeof CONFIDENCE_LABEL;
  nb_jours_utilises: number;
};

const toDay = (d: Date | string) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));

export async function readForecasts(input: z.infer<typeof readForecastsInput>, db: ReadOnlyDb): Promise<ReadForecastsOutput> {
  const empty = {
    perimetre: "France entière" as const,
    carburant: input.carburant,
    dateCalcul: null,
    tendance: null,
    confiance: null,
    nbJoursUtilises: null,
    utilisableEnAlerte: false,
    points: [],
  };
  let rows: Row[];
  try {
    rows = await db.query<Row>(FORECAST_SQL, [input.carburant]);
  } catch (error) {
    if (isUndefinedTable(error)) {
      return { ...empty, disponible: false, avertissement: "Les prévisions ne sont pas encore calculées sur la plateforme." };
    }
    throw error;
  }
  const first = rows[0];
  if (!first) return { ...empty, disponible: false, avertissement: "Aucune prévision pour ce carburant." };

  const confiance = CONFIDENCE_LABEL[first.confiance] ?? "faible";
  const utilisable = first.confiance === "high";
  return {
    disponible: true,
    perimetre: "France entière",
    carburant: input.carburant,
    dateCalcul: toDay(first.date_calcul),
    tendance: TREND_LABEL[first.tendance] ?? "stable",
    confiance,
    nbJoursUtilises: Number(first.nb_jours_utilises),
    utilisableEnAlerte: utilisable,
    avertissement: utilisable
      ? null
      : `Confiance ${confiance} : la prévision est seulement indicative et ne doit pas servir d'alerte (INV-5).`,
    points: rows.map((r) => ({
      date: toDay(r.date_cible),
      prixPrevuEuroLitre: Number(r.prix_prevu),
      basEuroLitre: Number(r.prix_bas),
      hautEuroLitre: Number(r.prix_haut),
    })),
  };
}

export function createReadForecastsTool(getDb: () => ReadOnlyDb = getDefaultDb) {
  return createTool({
    id: "read-forecasts",
    description:
      "Lit la dernière prévision NATIONALE du prix moyen d'un carburant sur 7 jours (pas de prévision par département), " +
      "avec l'intervalle à 80 %, la tendance et la confiance. Une prévision dont la confiance n'est pas élevée est seulement " +
      "indicative et ne doit jamais justifier une alerte (INV-5). Ne calcule aucune prévision.",
    inputSchema: readForecastsInput,
    outputSchema: readForecastsOutput,
    execute: async (input) => readForecasts(input, getDb()),
  });
}

export const readForecastsTool = createReadForecastsTool();
