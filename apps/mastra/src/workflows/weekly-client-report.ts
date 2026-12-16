import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { getDefaultDb, type ReadOnlyDb } from "../lib/db.js";
import { FUELS } from "../lib/http.js";
import { readForecasts, readForecastsOutput } from "../tools/read-forecasts.js";

/**
 * Weekly client report (point 2 of the task split, CAP for E06/US4).
 * 1. gather the market figures of the week (read-only),
 * 2. draft the report text,
 * 3. PAUSE until a human approves, edits or rejects it (INV-4).
 * The workflow never sends anything: after approval the platform does the sending.
 */

export const weeklyReportInput = z.object({
  clientId: z.string().min(1),
  codeDepartement: z.string().regex(/^([0-9]{2}|2[AB]|97[1-6])$/),
  carburant: z.enum(FUELS),
  semaineDu: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Premier jour de la semaine couverte (AAAA-MM-JJ)."),
});

const marketFigures = z.object({
  medianeSemaine: z.number().nullable(),
  medianeSemainePrecedente: z.number().nullable(),
  variationCentimes: z.number().nullable(),
  nbReleves: z.number().int(),
  nbStations: z.number().int(),
});

const gatheredSchema = weeklyReportInput.extend({
  marche: marketFigures,
  prevision: readForecastsOutput,
});

const draftSchema = gatheredSchema.extend({
  titre: z.string(),
  texte: z.string(),
  limites: z.array(z.string()),
});

export const reviewDecision = z.object({
  decision: z.enum(["valider", "modifier", "refuser"]),
  relecteur: z.string().min(1),
  texteModifie: z.string().optional().describe("Obligatoire si la décision est « modifier »."),
  note: z.string().optional(),
});

export const weeklyReportOutput = z.object({
  clientId: z.string(),
  statut: z.enum(["valide", "refuse"]),
  titre: z.string(),
  texteFinal: z.string().nullable(),
  relecteur: z.string(),
  decideLe: z.string(),
  note: z.string().nullable(),
  envoye: z.literal(false).describe("Le workflow n'envoie jamais rien : l'envoi revient à la plateforme après validation."),
});

export const MARKET_WEEK_SQL = `
WITH bornes AS (
  SELECT $3::date AS debut, $3::date + 7 AS fin, $3::date - 7 AS debut_prec
)
SELECT
  percentile_cont(0.5) WITHIN GROUP (ORDER BY p.prix_euro_litre)
    FILTER (WHERE p.date_publication >= b.debut)                            AS mediane_semaine,
  percentile_cont(0.5) WITHIN GROUP (ORDER BY p.prix_euro_litre)
    FILTER (WHERE p.date_publication <  b.debut)                            AS mediane_precedente,
  count(*)                    FILTER (WHERE p.date_publication >= b.debut)  AS nb_releves,
  count(DISTINCT p.station_id) FILTER (WHERE p.date_publication >= b.debut) AS nb_stations
FROM v_prix_valide p
JOIN v_station_commune sc USING (station_id)
CROSS JOIN bornes b
WHERE sc.code_departement = $1
  AND lower(p.carburant) = lower($2)
  AND p.date_publication >= b.debut_prec
  AND p.date_publication <  b.fin
`;

type MarketRow = {
  mediane_semaine: number | string | null;
  mediane_precedente: number | string | null;
  nb_releves: number | string;
  nb_stations: number | string;
};

const num = (v: number | string | null | undefined) => (v === null || v === undefined ? null : Number(v));
const euros = (v: number) => `${v.toFixed(3).replace(".", ",")} €/L`;

export async function readMarketWeek(input: z.infer<typeof weeklyReportInput>, db: ReadOnlyDb) {
  const [row] = await db.query<MarketRow>(MARKET_WEEK_SQL, [input.codeDepartement, input.carburant, input.semaineDu]);
  const medianeSemaine = num(row?.mediane_semaine);
  const medianeSemainePrecedente = num(row?.mediane_precedente);
  return {
    medianeSemaine,
    medianeSemainePrecedente,
    variationCentimes:
      medianeSemaine !== null && medianeSemainePrecedente !== null
        ? Math.round((medianeSemaine - medianeSemainePrecedente) * 1000) / 10
        : null,
    nbReleves: Number(row?.nb_releves ?? 0),
    nbStations: Number(row?.nb_stations ?? 0),
  };
}

/** Deterministic text: every figure comes from the gathered data, nothing is invented. */
export function writeWeeklyReport(data: z.infer<typeof gatheredSchema>) {
  const { marche, prevision } = data;
  const lignes: string[] = [];
  const limites: string[] = [
    "Consommation et transactions du client non disponibles (question ouverte OQ-1) : rapport limité au marché.",
  ];

  if (marche.medianeSemaine === null) {
    lignes.push(`Aucun prix ${data.carburant} valide n'a été relevé dans le département ${data.codeDepartement} cette semaine.`);
    limites.push("Pas de prix relevé sur la semaine : aucune comparaison possible.");
  } else {
    lignes.push(
      `Semaine du ${data.semaineDu}, département ${data.codeDepartement} : prix médian du ${data.carburant} ${euros(marche.medianeSemaine)} ` +
        `(${marche.nbReleves} relevés dans ${marche.nbStations} stations, flux officiel).`,
    );
    if (marche.variationCentimes !== null && marche.medianeSemainePrecedente !== null) {
      const sens = marche.variationCentimes > 0 ? "en hausse" : marche.variationCentimes < 0 ? "en baisse" : "stable";
      lignes.push(
        `Par rapport à la semaine précédente (${euros(marche.medianeSemainePrecedente)}) : ${sens}` +
          (marche.variationCentimes !== 0 ? ` de ${Math.abs(marche.variationCentimes).toFixed(1).replace(".", ",")} centime(s) par litre.` : "."),
      );
    } else {
      limites.push("Pas de prix la semaine précédente : variation non calculée.");
    }
  }

  if (prevision.disponible && prevision.utilisableEnAlerte) {
    const dernier = prevision.points.at(-1);
    if (dernier) lignes.push(`Prévision Carbulis à 7 jours (moyenne nationale) : ${euros(dernier.prixPrevuEuroLitre)} le ${dernier.date}, tendance ${prevision.tendance ?? "inconnue"} (estimation, non garantie).`);
  } else if (prevision.disponible) {
    limites.push(`Prévision non retenue : confiance ${prevision.confiance ?? "inconnue"}, seulement indicative (INV-5).`);
  } else {
    limites.push(prevision.avertissement ?? "Prévision indisponible.");
  }

  return {
    titre: `Rapport hebdomadaire carburant — semaine du ${data.semaineDu}`,
    texte: lignes.join("\n"),
    limites,
  };
}

export function createWeeklyClientReportWorkflow(getDb: () => ReadOnlyDb = getDefaultDb) {
  const gatherFigures = createStep({
    id: "gather-figures",
    description: "Lit les prix de la semaine et la prévision (lecture seule).",
    inputSchema: weeklyReportInput,
    outputSchema: gatheredSchema,
    execute: async ({ inputData }) => {
      const db = getDb();
      const [marche, prevision] = await Promise.all([
        readMarketWeek(inputData, db),
        readForecasts({ carburant: inputData.carburant }, db),
      ]);
      return { ...inputData, marche, prevision };
    },
  });

  const draftReport = createStep({
    id: "draft-report",
    description: "Rédige le rapport à partir des seuls chiffres collectés.",
    inputSchema: gatheredSchema,
    outputSchema: draftSchema,
    execute: async ({ inputData }) => ({ ...inputData, ...writeWeeklyReport(inputData) }),
  });

  const humanReview = createStep({
    id: "human-review",
    description: "Met le workflow en pause jusqu'à la décision d'un humain sur l'écran de validation.",
    inputSchema: draftSchema,
    outputSchema: weeklyReportOutput,
    suspendSchema: z.object({ clientId: z.string(), titre: z.string(), texte: z.string(), limites: z.array(z.string()), consigne: z.string() }),
    resumeSchema: reviewDecision,
    execute: async ({ inputData, resumeData, suspend }) => {
      if (!resumeData) {
        return suspend({
          clientId: inputData.clientId,
          titre: inputData.titre,
          texte: inputData.texte,
          limites: inputData.limites,
          consigne: "Rapport en attente de validation humaine : valider, modifier ou refuser. Rien n'est envoyé avant.",
        });
      }
      if (resumeData.decision === "modifier" && !resumeData.texteModifie?.trim()) {
        throw new Error("Décision « modifier » sans texte modifié.");
      }
      const refuse = resumeData.decision === "refuser";
      return {
        clientId: inputData.clientId,
        statut: refuse ? ("refuse" as const) : ("valide" as const),
        titre: inputData.titre,
        texteFinal: refuse ? null : resumeData.decision === "modifier" ? resumeData.texteModifie!.trim() : inputData.texte,
        relecteur: resumeData.relecteur,
        decideLe: new Date().toISOString(),
        note: resumeData.note ?? null,
        envoye: false as const,
      };
    },
  });

  return createWorkflow({
    id: "weekly-client-report",
    description: "Rapport hebdomadaire d'un client, mis en pause jusqu'à la validation d'un humain.",
    inputSchema: weeklyReportInput,
    outputSchema: weeklyReportOutput,
  })
    .then(gatherFigures)
    .then(draftReport)
    .then(humanReview)
    .commit();
}
