import { isUndefinedTable, type ReadOnlyDb } from "./db.js";
import { toIso } from "./paris-time.js";

/**
 * Current station closures, collected daily by the collector from the ministry's daily
 * file (migration 09, view v_fermeture_en_cours, journal source MINEFI_FERMETURES).
 *
 * The view is empty both when no station is closed AND when the collector does not run.
 * So closures are only reported as "known" if a closure collection succeeded recently;
 * otherwise the answer is "unknown", never "not closed" (INV-2).
 */

export const CLOSURES_SOURCE = "MINEFI_FERMETURES";
/** Same window as the view (derniere_vue >= now() - 3 days). */
export const CLOSURES_MAX_AGE_DAYS = 3;

export interface StationClosure {
  type: "temporaire" | "definitive";
  debut: string;
  fin: string | null;
}

export interface ClosuresInfo {
  connues: boolean;
  remarque: string;
  parStation: Map<number, StationClosure>;
}

export const CLOSURES_STATUS_SQL = `
SELECT to_regclass('v_fermeture_en_cours') IS NOT NULL AS vue_presente,
       EXISTS (
         SELECT 1 FROM collecte_api
         WHERE source = '${CLOSURES_SOURCE}'
           AND (statut = 'succes' OR (statut = 'partiel' AND nb_lignes_inserees > 0))
           AND date_debut >= now() - interval '${CLOSURES_MAX_AGE_DAYS} days'
       ) AS collecte_recente
`;

export const CLOSURES_SQL = `
SELECT station_id, fermeture_type, fermeture_debut, fermeture_fin
FROM v_fermeture_en_cours
WHERE station_id = ANY($1::int[])
`;

const UNKNOWN = (remarque: string): ClosuresInfo => ({ connues: false, remarque, parStation: new Map() });

const iso = (v: unknown) => toIso(v as Date | string | null);

export async function readClosures(db: ReadOnlyDb | null, stationIds: number[]): Promise<ClosuresInfo> {
  if (!db) return UNKNOWN("Fermetures inconnues : base non configurée. Une station peut être fermée pour travaux sans que Carbulis le sache.");
  let status: { vue_presente: boolean; collecte_recente: boolean } | undefined;
  try {
    [status] = await db.query<{ vue_presente: boolean; collecte_recente: boolean }>(CLOSURES_STATUS_SQL);
  } catch (error) {
    if (isUndefinedTable(error)) return UNKNOWN("Fermetures inconnues : collecte des fermetures pas encore installée.");
    throw error;
  }
  if (!status?.vue_presente) return UNKNOWN("Fermetures inconnues : collecte des fermetures pas encore installée.");
  if (!status.collecte_recente) {
    return UNKNOWN(`Fermetures inconnues : aucune collecte des fermetures réussie depuis ${CLOSURES_MAX_AGE_DAYS} jours.`);
  }
  const parStation = new Map<number, StationClosure>();
  if (stationIds.length > 0) {
    const rows = await db.query<{ station_id: number; fermeture_type: string; fermeture_debut: unknown; fermeture_fin: unknown }>(
      CLOSURES_SQL,
      [stationIds],
    );
    for (const r of rows) {
      parStation.set(Number(r.station_id), {
        type: r.fermeture_type === "D" ? "definitive" : "temporaire",
        debut: iso(r.fermeture_debut) ?? "",
        fin: iso(r.fermeture_fin),
      });
    }
  }
  return { connues: true, remarque: "Fermetures issues du fichier quotidien du ministère (collecte de moins de 3 jours).", parStation };
}
