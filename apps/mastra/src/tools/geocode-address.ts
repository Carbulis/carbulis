import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { type FetchLike, getJson } from "../lib/http.js";

/** Géoplateforme geocoding service (successor of api-adresse.data.gouv.fr). */
export const GEOCODE_URL = "https://data.geopf.fr/geocodage/search";

/** Below this score the result is reported as uncertain. */
export const MIN_CONFIDENT_SCORE = 0.5;

export const geocodeAddressInput = z.object({
  adresse: z.string().min(3).max(200).describe("Adresse, commune ou code postal en France."),
  maxResults: z.number().int().min(1).max(5).default(3),
});

const geocodeResult = z.object({
  libelle: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  codePostal: z.string().nullable(),
  commune: z.string().nullable(),
  codeInsee: z.string().nullable(),
  score: z.number().describe("Confiance de 0 à 1."),
  incertain: z.boolean(),
});

export const geocodeAddressOutput = z.object({
  found: z.boolean(),
  results: z.array(geocodeResult),
});

export type GeocodeAddressOutput = z.infer<typeof geocodeAddressOutput>;

type Feature = {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, unknown>;
};

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export async function geocodeAddress(
  adresse: string,
  maxResults: number,
  fetchFn: FetchLike,
): Promise<GeocodeAddressOutput> {
  const url = `${GEOCODE_URL}?q=${encodeURIComponent(adresse)}&limit=${maxResults}&index=address`;
  const body = (await getJson(fetchFn, url)) as { features?: Feature[] };
  const results = (body.features ?? []).flatMap((feature) => {
    const coords = feature.geometry?.coordinates;
    const p = feature.properties ?? {};
    if (!coords || coords.length < 2) return [];
    const score = typeof p.score === "number" ? p.score : 0;
    return [{
      libelle: str(p.label) ?? adresse,
      longitude: coords[0],
      latitude: coords[1],
      codePostal: str(p.postcode),
      commune: str(p.city),
      codeInsee: str(p.citycode),
      score,
      incertain: score < MIN_CONFIDENT_SCORE,
    }];
  });
  return { found: results.length > 0, results };
}

export function createGeocodeAddressTool(fetchFn: FetchLike = fetch) {
  return createTool({
    id: "geocode-address",
    description:
      "Convertit une adresse française en coordonnées (latitude, longitude) avec le service public de la Géoplateforme. " +
      "Renvoie un score de confiance ; si « incertain » est vrai, demander à l'utilisateur de préciser l'adresse. " +
      "À appeler avant « find-nearby-stations » quand l'utilisateur donne une adresse plutôt que des coordonnées.",
    inputSchema: geocodeAddressInput,
    outputSchema: geocodeAddressOutput,
    execute: async ({ adresse, maxResults }) => geocodeAddress(adresse, maxResults ?? 3, fetchFn),
  });
}

export const geocodeAddressTool = createGeocodeAddressTool();
