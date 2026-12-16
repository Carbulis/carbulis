import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { getDefaultDb, type ReadOnlyDb } from "../lib/db.js";
import { toInstant, toIso } from "../lib/paris-time.js";

/**
 * Daily monitoring of the price collection (point 2 of the task split).
 * Reads the collection log (collecte_api) and the freshness of the prices, then
 * classifies the situation. It only reports: no automatic action, no sending.
 */

export const monitoringInput = z.object({
  intervalleAttenduMinutes: z.number().int().positive().default(30).describe("Fréquence prévue de la collecte."),
});

const logFigures = z.object({
  nbCollectes24h: z.number().int(),
  nbEchecs24h: z.number().int(),
  nbPartiels24h: z.number().int(),
  lignesInserees24h: z.number().int(),
  derniereReussite: z.string().nullable(),
  dernierMessageErreur: z.string().nullable(),
  dernierPrixPublie: z.string().nullable(),
});

export const monitoringOutput = z.object({
  niveau: z.enum(["ok", "attention", "critique"]),
  constats: z.array(z.string()),
  chiffres: logFigures,
  verifieLe: z.string(),
});

export const COLLECTION_LOG_SQL = `
SELECT
  count(*)                                       AS nb_collectes,
  count(*) FILTER (WHERE statut = 'echec')       AS nb_echecs,
  count(*) FILTER (WHERE statut = 'partiel')     AS nb_partiels,
  coalesce(sum(nb_lignes_inserees), 0)           AS lignes_inserees,
  max(date_debut) FILTER (WHERE statut = 'succes') AS derniere_reussite,
  (SELECT message_erreur FROM collecte_api
    WHERE statut = 'echec' ORDER BY date_debut DESC LIMIT 1) AS dernier_message_erreur,
  (SELECT max(date_publication) FROM releve_prix)  AS dernier_prix_publie
FROM collecte_api
WHERE date_debut >= now() - interval '24 hours'
`;

type LogRow = {
  nb_collectes: number | string;
  nb_echecs: number | string;
  nb_partiels: number | string;
  lignes_inserees: number | string;
  derniere_reussite: Date | string | null;
  dernier_message_erreur: string | null;
  dernier_prix_publie: Date | string | null;
};

const iso = (v: Date | string | null) => toIso(v);
const minutesSince = (v: string | null, now: Date) => (v === null ? null : Math.round((now.getTime() - (toInstant(v)?.getTime() ?? now.getTime())) / 60000));

export async function readCollectionLog(db: ReadOnlyDb): Promise<z.infer<typeof logFigures>> {
  const [row] = await db.query<LogRow>(COLLECTION_LOG_SQL);
  return {
    nbCollectes24h: Number(row?.nb_collectes ?? 0),
    nbEchecs24h: Number(row?.nb_echecs ?? 0),
    nbPartiels24h: Number(row?.nb_partiels ?? 0),
    lignesInserees24h: Number(row?.lignes_inserees ?? 0),
    derniereReussite: iso(row?.derniere_reussite ?? null),
    dernierMessageErreur: row?.dernier_message_erreur ?? null,
    dernierPrixPublie: iso(row?.dernier_prix_publie ?? null),
  };
}

/** Rules, from the most to the least serious. Thresholds are relative to the expected interval. */
export function assessCollection(chiffres: z.infer<typeof logFigures>, intervalleMinutes: number, now: Date = new Date()) {
  const critiques: string[] = [];
  const attentions: string[] = [];
  const attendues = Math.floor((24 * 60) / intervalleMinutes);

  const depuisReussite = minutesSince(chiffres.derniereReussite, now);
  if (depuisReussite === null) {
    critiques.push("Aucune collecte réussie depuis 24 h.");
  } else if (depuisReussite > 3 * intervalleMinutes) {
    critiques.push(`Dernière collecte réussie il y a ${depuisReussite} min (attendu : toutes les ${intervalleMinutes} min).`);
  }

  if (chiffres.nbCollectes24h > 0) {
    const tauxEchec = chiffres.nbEchecs24h / chiffres.nbCollectes24h;
    if (tauxEchec > 0.2) {
      attentions.push(`${chiffres.nbEchecs24h} échec(s) sur ${chiffres.nbCollectes24h} collectes en 24 h (${Math.round(tauxEchec * 100)} %).`);
    }
  }
  if (chiffres.nbCollectes24h < attendues / 2) {
    attentions.push(`Seulement ${chiffres.nbCollectes24h} collecte(s) en 24 h pour environ ${attendues} attendues.`);
  }
  if (chiffres.nbCollectes24h > 0 && chiffres.lignesInserees24h === 0) {
    attentions.push("Aucun nouveau prix inséré en 24 h : vérifier le format de l'API publique (risque RISQUE-2).");
  }
  const depuisPrix = minutesSince(chiffres.dernierPrixPublie, now);
  if (depuisPrix !== null && depuisPrix > 6 * 60) {
    attentions.push(`Le prix le plus récent en base date de ${Math.round(depuisPrix / 60)} h.`);
  }
  if (chiffres.dernierMessageErreur && (critiques.length > 0 || attentions.length > 0)) {
    attentions.push(`Dernier message d'erreur : ${chiffres.dernierMessageErreur}`);
  }

  const niveau = critiques.length > 0 ? "critique" : attentions.length > 0 ? "attention" : "ok";
  const constats = [...critiques, ...attentions];
  if (niveau === "ok") constats.push(`Collecte normale : ${chiffres.nbCollectes24h} collectes et ${chiffres.lignesInserees24h} prix insérés en 24 h.`);
  return { niveau, constats } as const;
}

export function createCollectionMonitoringWorkflow(getDb: () => ReadOnlyDb = getDefaultDb, now: () => Date = () => new Date()) {
  const readLog = createStep({
    id: "read-collection-log",
    description: "Lit le journal des collectes des dernières 24 h (lecture seule).",
    inputSchema: monitoringInput,
    outputSchema: z.object({ intervalleAttenduMinutes: z.number(), chiffres: logFigures }),
    execute: async ({ inputData }) => ({
      intervalleAttenduMinutes: inputData.intervalleAttenduMinutes ?? 30,
      chiffres: await readCollectionLog(getDb()),
    }),
  });

  const assess = createStep({
    id: "assess-collection",
    description: "Classe la situation en ok, attention ou critique.",
    inputSchema: z.object({ intervalleAttenduMinutes: z.number(), chiffres: logFigures }),
    outputSchema: monitoringOutput,
    execute: async ({ inputData }) => {
      const date = now();
      return { ...assessCollection(inputData.chiffres, inputData.intervalleAttenduMinutes, date), chiffres: inputData.chiffres, verifieLe: date.toISOString() };
    },
  });

  return createWorkflow({
    id: "collection-monitoring",
    description: "Surveillance quotidienne de la collecte des prix : journal des collectes et fraîcheur des prix.",
    inputSchema: monitoringInput,
    outputSchema: monitoringOutput,
  })
    .then(readLog)
    .then(assess)
    .commit();
}
