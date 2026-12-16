import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { ageInHours, type FetchLike, FUELS, getJson, STALE_AFTER_HOURS } from "../lib/http.js";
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

export async function getLivePrices(
  stationId: number,
  fetchFn: FetchLike,
  now: Date = new Date(),
): Promise<GetLivePricesOutput> {
  const url = `${LIVE_PRICES_URL}?where=${encodeURIComponent(`id=${stationId}`)}&limit=1`;
  const body = (await getJson(fetchFn, url)) as { results?: Record<string, unknown>[] };
  const record = body.results?.[0];
  const base = { stationId, source: "data.economie.gouv.fr (flux instantané v2)", consulteLe: now.toISOString() };
  if (!record) {
    return { ...base, found: false, adresse: null, ville: null, codePostal: null, prix: [], horaires: null };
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
  };
}

export function createGetLivePricesTool(fetchFn: FetchLike = fetch) {
  return createTool({
    id: "get-live-prices",
    description:
      "Donne les prix actuels d'une station à partir du flux public officiel (mis à jour toutes les 10 minutes), " +
      "avec la date de mise à jour de chaque carburant, l'indicateur « périmé », les ruptures et les horaires du jour " +
      "(ouverte ou fermée maintenant selon les horaires publiés). " +
      "À utiliser quand l'utilisateur demande le prix maintenant dans une station précise.",
    inputSchema: getLivePricesInput,
    outputSchema: getLivePricesOutput,
    execute: async ({ stationId }) => getLivePrices(stationId, fetchFn),
  });
}

export const getLivePricesTool = createGetLivePricesTool();
