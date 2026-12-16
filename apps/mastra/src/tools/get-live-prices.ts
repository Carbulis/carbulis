import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { ageInHours, type FetchLike, FUELS, getJson, STALE_AFTER_HOURS } from "../lib/http.js";
import { readClosures } from "../lib/closures.js";
import { getDefaultDb, type ReadOnlyDb } from "../lib/db.js";
import { openingStatus } from "../lib/opening-hours.js";

/** Public feed "Prix des carburants en France – Flux instantané – v2" (Licence Ouverte, Etalab). */
export const LIVE_PRICES_URL =
  "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records";

export const getLivePricesInput = z.object({
  stationId: z.number().int().positive().describe("Identifiant officiel de la station (station_id)."),
});

const livePrice = z.object({
  carburant: z.enum(FUELS),
  prixEuroLitre: z.number().nullable().describe("Null si le carburant n'est pas vendu ou en rupture."),
  dateMiseAJour: z.string().nullable(),
  ageHeures: z.number().nullable(),
  perime: z.boolean().describe(`Vrai si le prix a plus de ${STALE_AFTER_HOURS} h : à signaler, jamais à masquer.`),
  enRupture: z.boolean(),
});

export const getLivePricesOutput = z.object({
  found: z.boolean(),
  stationId: z.number().int(),
  adresse: z.string().nullable(),
  ville: z.string().nullable(),
  codePostal: z.string().nullable(),
  prix: z.array(livePrice),
  horaires: z.object({
    horairesConnus: z.boolean(),
    fermeeAujourdhui: z.boolean().nullable(),
    ouverteMaintenant: z.boolean().nullable().describe("Selon les horaires publiés ; null si inconnu. Ne couvre pas les fermetures pour travaux."),
    creneauxAujourdhui: z.array(z.string()),
    automatePaiement24h: z.boolean().describe("Automate de paiement 24 h/24 déclaré : ne veut pas dire station ouverte en continu."),
    remarque: z.string(),
  }).nullable(),
  fermeture: z.object({
    connue: z.boolean().describe("Faux : on ne sait pas si la station est fermée pour travaux ou arrêt ; ne pas dire « pas de fermeture »."),
    enCours: z.boolean().nullable(),
    type: z.enum(["temporaire", "definitive"]).nullable(),
    debut: z.string().nullable(),
    fin: z.string().nullable(),
    remarque: z.string(),
  }),
  source: z.string(),
  consulteLe: z.string(),
});

export type GetLivePricesOutput = z.infer<typeof getLivePricesOutput>;

/** Field prefix of each fuel in the feed. */
const FEED_PREFIX: Record<(typeof FUELS)[number], string> = {
  Gazole: "gazole",
  SP95: "sp95",
  E85: "e85",
  GPLc: "gplc",
  E10: "e10",
  SP98: "sp98",
};

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : typeof value === "number" ? String(value) : null;
}

function asNumber(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function asList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") return value.split(/[;,]/).map((v) => v.trim()).filter(Boolean);
  return [];
}

/** Closures come from the database (daily collection); the live feed has none. */
async function closureOf(stationId: number, db: ReadOnlyDb | null) {
  const info = await readClosures(db, [stationId]).catch(() => null);
  if (!info) return { connue: false, enCours: null, type: null, debut: null, fin: null, remarque: "Fermetures inconnues : lecture impossible." };
  const c = info.parStation.get(stationId);
  return {
    connue: info.connues,
    enCours: info.connues ? Boolean(c) : null,
    type: c?.type ?? null,
    debut: c?.debut ?? null,
    fin: c?.fin ?? null,
    remarque: info.remarque,
  };
}

export async function getLivePrices(
  stationId: number,
  fetchFn: FetchLike,
  now: Date = new Date(),
  db: ReadOnlyDb | null = null,
): Promise<GetLivePricesOutput> {
  // timezone=Europe/Paris: dates come back in Paris time (+01:00 / +02:00), as stored by the collector.
  const url = `${LIVE_PRICES_URL}?where=${encodeURIComponent(`id=${stationId}`)}&limit=1&timezone=Europe%2FParis`;
  const body = (await getJson(fetchFn, url)) as { results?: Record<string, unknown>[] };
  const record = body.results?.[0];
  const base = { stationId, source: "data.economie.gouv.fr (flux instantané v2)", consulteLe: now.toISOString() };
  if (!record) {
    return { ...base, found: false, adresse: null, ville: null, codePostal: null, prix: [], horaires: null, fermeture: await closureOf(stationId, db) };
  }
  const unavailable = asList(record.carburants_indisponibles).map((f) => f.toLowerCase());
  const prix = FUELS.map((carburant) => {
    const prefix = FEED_PREFIX[carburant];
    const prixEuroLitre = asNumber(record[`${prefix}_prix`]);
    const dateMiseAJour = asString(record[`${prefix}_maj`]);
    const ageHeures = ageInHours(dateMiseAJour, now);
    return {
      carburant,
      prixEuroLitre,
      dateMiseAJour,
      ageHeures,
      perime: ageHeures !== null && ageHeures > STALE_AFTER_HOURS,
      enRupture: unavailable.includes(carburant.toLowerCase()),
    };
  }).filter((p) => p.prixEuroLitre !== null || p.enRupture);
  return {
    ...base,
    found: true,
    adresse: asString(record.adresse),
    ville: asString(record.ville),
    codePostal: asString(record.cp),
    prix,
    horaires: openingStatus(record.horaires, record.horaires_automate_24_24, now),
    fermeture: await closureOf(stationId, db),
  };
}

/** The database is optional here: without it, prices and hours still work and closures are "unknown". */
function optionalDb(getDb: () => ReadOnlyDb): ReadOnlyDb | null {
  try {
    return getDb();
  } catch {
    return null;
  }
}

export function createGetLivePricesTool(fetchFn: FetchLike = fetch, getDb: () => ReadOnlyDb = getDefaultDb) {
  return createTool({
    id: "get-live-prices",
    description:
      "Donne les prix actuels d'une station à partir du flux public officiel (mis à jour toutes les 10 minutes), " +
      "avec la date de mise à jour de chaque carburant, l'indicateur « périmé », les ruptures et les horaires du jour " +
      "(ouverte ou fermée maintenant selon les horaires publiés) et les fermetures pour travaux ou arrêt si elles sont connues. " +
      "À utiliser quand l'utilisateur demande le prix maintenant dans une station précise.",
    inputSchema: getLivePricesInput,
    outputSchema: getLivePricesOutput,
    execute: async ({ stationId }) => getLivePrices(stationId, fetchFn, new Date(), optionalDb(getDb)),
  });
}

export const getLivePricesTool = createGetLivePricesTool();
