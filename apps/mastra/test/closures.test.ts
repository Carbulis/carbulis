import { describe, expect, it } from "vitest";
import { readClosures } from "../src/lib/closures.js";
import type { ReadOnlyDb } from "../src/lib/db.js";
import { findNearbyStations } from "../src/tools/find-nearby-stations.js";
import { getLivePrices } from "../src/tools/get-live-prices.js";
import { fakeFetch } from "./helpers.js";

const NOW = new Date("2026-12-16T14:00:00Z");

/** Fake DB routed by query: closure status, closures of the view, nearby stations. */
function db(opts: { status?: { vue_presente: boolean; collecte_recente: boolean } | Error; closures?: Record<string, unknown>[]; nearby?: Record<string, unknown>[] }) {
  const calls: { sql: string; params?: unknown[] }[] = [];
  const d: ReadOnlyDb = {
    async query<T extends Record<string, unknown>>(sql: string, params?: unknown[]) {
      calls.push({ sql, params });
      if (sql.includes("to_regclass")) {
        if (opts.status instanceof Error) throw opts.status;
        return [opts.status ?? { vue_presente: false, collecte_recente: false }] as unknown as T[];
      }
      if (sql.includes("FROM v_fermeture_en_cours")) return (opts.closures ?? []) as T[];
      return (opts.nearby ?? []) as T[];
    },
  };
  return { d, calls };
}

const KNOWN = { vue_presente: true, collecte_recente: true };
const CLOSED_2 = { station_id: 2, fermeture_type: "T", fermeture_debut: "2025-10-08T00:00:00Z", fermeture_fin: "2026-12-31T00:00:00Z" };

describe("readClosures", () => {
  it("is unknown without a database, without the view, or without a recent collection", async () => {
    expect((await readClosures(null, [1])).connues).toBe(false);
    expect((await readClosures(db({ status: { vue_presente: false, collecte_recente: false } }).d, [1])).remarque).toContain("pas encore installée");
    expect((await readClosures(db({ status: { vue_presente: true, collecte_recente: false } }).d, [1])).remarque).toContain("3 jours");
    const missing = Object.assign(new Error("relation does not exist"), { code: "42P01" });
    expect((await readClosures(db({ status: missing }).d, [1])).connues).toBe(false);
  });

  it("reads current closures when the collection is recent", async () => {
    const { d, calls } = db({ status: KNOWN, closures: [CLOSED_2] });
    const info = await readClosures(d, [1, 2]);
    expect(info.connues).toBe(true);
    expect(info.parStation.get(2)).toEqual({ type: "temporaire", debut: "2025-10-08T02:00:00+02:00", fin: "2026-12-31T01:00:00+01:00" });
    expect(info.parStation.has(1)).toBe(false);
    expect(calls.at(-1)?.params).toEqual([[1, 2]]);
  });
});

describe("findNearbyStations with closures", () => {
  const row = (id: number, price: number) => ({ station_id: id, adresse: "x", code_postal: "83000", automate_24_24: false, distance_km: 1, prix_euro_litre: price, date_prix: "2026-12-16T09:00:00Z", en_rupture: false });

  it("flags a closed station, puts it last and says open ones are not closed", async () => {
    const { d } = db({ status: KNOWN, closures: [CLOSED_2], nearby: [row(1, 1.8), row(2, 1.5)] });
    const out = await findNearbyStations({ latitude: 43.1, longitude: 5.9, carburant: "Gazole", rayonKm: 5, tri: "prix", maxResults: 10 }, d, NOW);
    expect(out.fermeturesConnues).toBe(true);
    expect(out.stations.map((s) => [s.stationId, s.fermee])).toEqual([[1, false], [2, true]]);
    expect(out.stations[1]?.fermeture?.type).toBe("temporaire");
  });

  it("says unknown (null), never false, when closures are not collected", async () => {
    const { d } = db({ status: { vue_presente: true, collecte_recente: false }, nearby: [row(1, 1.8)] });
    const out = await findNearbyStations({ latitude: 43.1, longitude: 5.9, carburant: "Gazole", rayonKm: 5, tri: "prix", maxResults: 10 }, d, NOW);
    expect(out.fermeturesConnues).toBe(false);
    expect(out.stations[0]?.fermee).toBeNull();
  });
});

describe("getLivePrices with closures", () => {
  const feed = () => fakeFetch({ results: [{ id: 2, ville: "Villers-Cotterêts", cp: "02600", gazole_prix: 1.8, gazole_maj: "2026-12-16T08:00:00+00:00" }] }).fetchFn;

  it("works without database and says closures are unknown", async () => {
    const out = await getLivePrices(2, feed(), NOW, null);
    expect(out.fermeture).toMatchObject({ connue: false, enCours: null });
    expect(out.prix[0]?.prixEuroLitre).toBe(1.8);
  });

  it("adds the current closure from the database", async () => {
    const out = await getLivePrices(2, feed(), NOW, db({ status: KNOWN, closures: [CLOSED_2] }).d);
    expect(out.fermeture).toMatchObject({ connue: true, enCours: true, type: "temporaire" });
  });
});
