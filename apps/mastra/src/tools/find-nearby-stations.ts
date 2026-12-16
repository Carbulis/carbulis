import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { readClosures } from "../lib/closures.js";
import { getDefaultDb, type ReadOnlyDb } from "../lib/db.js";
import { toIso } from "../lib/paris-time.js";
import { ageInHours, FUELS, STALE_AFTER_HOURS } from "../lib/http.js";

export const findNearbyStationsInput = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  carburant: z.enum(FUELS).describe("Carburant recherché."),
  rayonKm: z.number().positive().max(50).default(10),
  tri: z.enum(["prix", "distance"]).default("prix"),
  maxResults: z.number().int().min(1).max(20).default(10),
});

const nearbyStation = z.object({
  stationId: z.number().int(),
  adresse: z.string().nullable(),
  codePostal: z.string(),
  distanceKm: z.number(),
  prixEuroLitre: z.number().nullable(),
  datePrix: z.string().nullable(),
  ageHeures: z.number().nullable(),
  perime: z.boolean(),
  fermee: z.boolean().nullable().describe("Fermeture temporaire ou définitive en cours (fichier quotidien du ministère). null = inconnu : ne jamais le présenter comme « ouverte »."),
  fermeture: z.object({ type: z.enum(["temporaire", "definitive"]), debut: z.string(), fin: z.string().nullable() }).nullable(),
  enRupture: z.boolean(),
  automate24h: z.boolean(),
});

export const findNearbyStationsOutput = z.object({
  carburant: z.enum(FUELS),
  rayonKm: z.number(),
  fermeturesConnues: z.boolean(),
  remarqueFermetures: z.string(),
  stations: z.array(nearbyStation),
});

export type FindNearbyStationsInput = z.infer<typeof findNearbyStationsInput>;
export type FindNearbyStationsOutput = z.infer<typeof findNearbyStationsOutput>;

/**
 * Haversine distance computed in SQL, with a bounding-box prefilter.
 * Stations with missing or invalid coordinates are excluded; closed stations and
 * stockouts are kept and flagged, never hidden.
 */
export const NEARBY_STATIONS_SQL = `
WITH params AS (
  SELECT $1::float8 AS lat, $2::float8 AS lon, $3::float8 AS radius_km, $4::text AS fuel
),
candidates AS (
  SELECT s.station_id, s.adresse, s.code_postal, s.automate_24_24,
         2 * 6371 * asin(sqrt(
           power(sin(radians(s.latitude::float8 - p.lat) / 2), 2) +
           cos(radians(p.lat)) * cos(radians(s.latitude::float8)) *
           power(sin(radians(s.longitude::float8 - p.lon) / 2), 2)
         )) AS distance_km
  FROM station s, params p
  WHERE s.latitude IS NOT NULL AND s.longitude IS NOT NULL
    AND s.statut_coordonnees NOT IN ('manquante', 'invalide')
    AND s.latitude  BETWEEN p.lat - p.radius_km / 111.0 AND p.lat + p.radius_km / 111.0
    AND s.longitude BETWEEN p.lon - p.radius_km / (111.0 * cos(radians(p.lat)))
                        AND p.lon + p.radius_km / (111.0 * cos(radians(p.lat)))
)
SELECT c.station_id, c.adresse, c.code_postal, c.automate_24_24,
       round(c.distance_km::numeric, 2)::float8 AS distance_km,
       dp.prix_euro_litre::float8 AS prix_euro_litre,
       dp.date_publication AS date_prix,
       EXISTS (SELECT 1 FROM rupture r
               WHERE r.station_id = c.station_id AND r.carburant_id = cb.carburant_id
                 AND r.rupture_debut <= LOCALTIMESTAMP
                 AND (r.rupture_fin IS NULL OR r.rupture_fin > LOCALTIMESTAMP)) AS en_rupture
FROM candidates c
CROSS JOIN params p
JOIN carburant cb ON lower(cb.libelle) = lower(p.fuel)
LEFT JOIN v_dernier_prix dp ON dp.station_id = c.station_id AND dp.carburant_id = cb.carburant_id
WHERE c.distance_km <= p.radius_km
  AND (dp.station_id IS NOT NULL OR EXISTS (
        SELECT 1 FROM rupture r WHERE r.station_id = c.station_id AND r.carburant_id = cb.carburant_id
          AND (r.rupture_fin IS NULL OR r.rupture_fin > LOCALTIMESTAMP)))
`;

type Row = {
  station_id: number;
  adresse: string | null;
  code_postal: string;
  automate_24_24: boolean;
  distance_km: number;
  prix_euro_litre: number | null;
  date_prix: Date | string | null;
  en_rupture: boolean;
};

export async function findNearbyStations(
  input: FindNearbyStationsInput,
  db: ReadOnlyDb,
  now: Date = new Date(),
): Promise<FindNearbyStationsOutput> {
  const rayonKm = input.rayonKm ?? 10;
  const tri = input.tri ?? "prix";
  const maxResults = input.maxResults ?? 10;
  const rows = await db.query<Row>(NEARBY_STATIONS_SQL, [input.latitude, input.longitude, rayonKm, input.carburant]);

  const stations = rows.map((r) => {
    const ageHeures = ageInHours(r.date_prix, now);
    return {
      stationId: Number(r.station_id),
      adresse: r.adresse,
      codePostal: r.code_postal,
      distanceKm: Number(r.distance_km),
      prixEuroLitre: r.prix_euro_litre === null ? null : Number(r.prix_euro_litre),
      datePrix: toIso(r.date_prix),
      ageHeures,
      perime: ageHeures !== null && ageHeures > STALE_AFTER_HOURS,
      fermee: null as boolean | null,
      fermeture: null as { type: "temporaire" | "definitive"; debut: string; fin: string | null } | null,
      enRupture: Boolean(r.en_rupture),
      automate24h: Boolean(r.automate_24_24),
    };
  });

  const closures = await readClosures(db, stations.map((s) => s.stationId));
  for (const s of stations) {
    const c = closures.parStation.get(s.stationId);
    s.fermee = closures.connues ? Boolean(c) : null;
    s.fermeture = c ?? null;
  }

  // Usable stations first (open, in stock, recent price), then the others, still shown.
  const usable = (s: (typeof stations)[number]) => s.fermee !== true && !s.enRupture && !s.perime && s.prixEuroLitre !== null;
  stations.sort((a, b) => {
    if (usable(a) !== usable(b)) return usable(a) ? -1 : 1;
    if (tri === "prix" && a.prixEuroLitre !== null && b.prixEuroLitre !== null && a.prixEuroLitre !== b.prixEuroLitre) {
      return a.prixEuroLitre - b.prixEuroLitre;
    }
    return a.distanceKm - b.distanceKm;
  });

  return {
    carburant: input.carburant,
    rayonKm,
    fermeturesConnues: closures.connues,
    remarqueFermetures: closures.remarque,
    stations: stations.slice(0, maxResults),
  };
}

export function createFindNearbyStationsTool(getDb: () => ReadOnlyDb = getDefaultDb) {
  return createTool({
    id: "find-nearby-stations",
    description:
      "Liste les stations proches d'un point (latitude, longitude) qui vendent un carburant, dans un rayon donné, " +
      "triées par prix ou par distance, avec le dernier prix valide et sa date. " +
      "Les stations fermées (travaux, arrêt), en rupture ou au prix périmé sont placées en fin de liste, jamais masquées. " +
      "Si fermeturesConnues est faux, les fermetures sont inconnues : le dire. Avant de recommander une station, vérifier ses " +
      "horaires et ses ruptures du moment avec get-live-prices (les ruptures en base peuvent être anciennes). " +
      "Si l'utilisateur donne une adresse, appeler d'abord « geocode-address ».",
    inputSchema: findNearbyStationsInput,
    outputSchema: findNearbyStationsOutput,
    execute: async (input) => findNearbyStations(input, getDb()),
  });
}

export const findNearbyStationsTool = createFindNearbyStationsTool();
