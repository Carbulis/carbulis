import { describe, expect, it } from "vitest";
import { draftAlert } from "../src/tools/draft-alert.js";
import { findNearbyStations } from "../src/tools/find-nearby-stations.js";
import { readForecasts } from "../src/tools/read-forecasts.js";
import { carbulisTools } from "../src/tools/index.js";
import { fakeDb } from "./helpers.js";

const NOW = new Date("2026-12-16T12:00:00Z");

const row = (over: Record<string, unknown>) => ({
  station_id: 1, adresse: "x", code_postal: "83000", automate_24_24: false, distance_km: 1,
  prix_euro_litre: 1.7, date_prix: "2026-12-16T09:00:00Z", fermee: false, en_rupture: false, ...over,
});

describe("findNearbyStations", () => {
  it("sorts usable stations by price and keeps closed or stale ones at the end", async () => {
    const { db, calls } = fakeDb([
      row({ station_id: 1, prix_euro_litre: 1.75, distance_km: 0.5 }),
      row({ station_id: 2, prix_euro_litre: 1.60, en_rupture: true }),
      row({ station_id: 3, prix_euro_litre: 1.65, distance_km: 3 }),
      row({ station_id: 4, prix_euro_litre: 1.55, date_prix: "2026-12-01T09:00:00Z" }),
    ]);
    const out = await findNearbyStations({ latitude: 43.12, longitude: 5.93, carburant: "Gazole", rayonKm: 5, tri: "prix", maxResults: 10 }, db, NOW);
    expect(out.stations.map((s) => s.stationId)).toEqual([3, 1, 4, 2]);
    expect(out.stations.find((s) => s.stationId === 2)?.fermee).toBeNull();
    expect(out.fermeturesConnues).toBe(false);
    expect(out.stations.find((s) => s.stationId === 4)?.perime).toBe(true);
    expect(calls[0]?.params).toEqual([43.12, 5.93, 5, "Gazole"]);
  });

  it("can sort by distance", async () => {
    const { db } = fakeDb([row({ station_id: 1, distance_km: 4, prix_euro_litre: 1.5 }), row({ station_id: 2, distance_km: 1, prix_euro_litre: 1.9 })]);
    const out = await findNearbyStations({ latitude: 43, longitude: 6, carburant: "E10", rayonKm: 10, tri: "distance", maxResults: 10 }, db, NOW);
    expect(out.stations.map((s) => s.stationId)).toEqual([2, 1]);
  });
});

describe("readForecasts", () => {
  const f = (over: Record<string, unknown>) => ({ date_calcul: "2026-12-16", date_cible: "2026-12-17", prix_prevu: 1.7, prix_bas: 1.68, prix_haut: 1.72, tendance: "down", confiance: "high", nb_jours_utilises: 14, ...over });

  it("reads the national forecast; usable for alerts only with high confidence (INV-5)", async () => {
    const { db, calls } = fakeDb([f({}), f({ date_cible: "2026-12-18" })]);
    const good = await readForecasts({ carburant: "Gazole" }, db);
    expect(good).toMatchObject({ disponible: true, perimetre: "France entière", tendance: "baisse", confiance: "élevée", utilisableEnAlerte: true, avertissement: null });
    expect(good.points[0]).toEqual({ date: "2026-12-17", prixPrevuEuroLitre: 1.7, basEuroLitre: 1.68, hautEuroLitre: 1.72 });
    expect(calls[0]?.params).toEqual(["Gazole"]);

    const weak = await readForecasts({ carburant: "Gazole" }, fakeDb([f({ confiance: "medium" })]).db);
    expect(weak.utilisableEnAlerte).toBe(false);
    expect(weak.avertissement).toContain("INV-5");
  });

  it("reports unavailable forecasts while the table does not exist", async () => {
    const missing = Object.assign(new Error('relation "prevision" does not exist'), { code: "42P01" });
    const out = await readForecasts({ carburant: "SP98" }, fakeDb(missing).db);
    expect(out).toMatchObject({ disponible: false, utilisableEnAlerte: false });
  });
});

describe("draftAlert", () => {
  it("never sends: status is pending human validation", () => {
    const out = draftAlert(
      { clientId: "c1", type: "derive_depenses", titre: "Dépenses en hausse", message: "Vos dépenses ont augmenté de 8 %.", justification: "Médiane locale 1,65 €/L contre 1,78 €/L payé.", outilsUtilises: ["run-read-only-sql"] },
      NOW,
      () => "id-1",
    );
    expect(out).toMatchObject({ draftId: "id-1", statut: "en_attente_validation", envoye: false });
  });
});

describe("carbulisTools", () => {
  it("exposes at least 5 tools, each with a description and typed schemas", () => {
    const tools = Object.values(carbulisTools);
    expect(tools.length).toBeGreaterThanOrEqual(5);
    for (const tool of tools) {
      expect(tool.description.length).toBeGreaterThan(50);
      expect(tool.inputSchema).toBeDefined();
      expect(tool.outputSchema).toBeDefined();
    }
  });
});
