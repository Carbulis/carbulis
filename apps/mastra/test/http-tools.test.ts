import { describe, expect, it } from "vitest";
import { geocodeAddress } from "../src/tools/geocode-address.js";
import { getLivePrices } from "../src/tools/get-live-prices.js";
import { fakeFetch } from "./helpers.js";

const NOW = new Date("2026-12-16T12:00:00Z");

describe("getLivePrices", () => {
  it("maps fuel prices with their date, staleness and stockouts", async () => {
    const { fetchFn, urls } = fakeFetch({
      results: [{
        id: 83000001, adresse: "1 avenue de la Mer", ville: "Toulon", cp: "83000",
        gazole_prix: 1.659, gazole_maj: "2026-12-16T10:00:00+00:00",
        e10_prix: 1.712, e10_maj: "2026-12-10T08:00:00+00:00",
        carburants_indisponibles: "SP98",
      }],
    });
    const out = await getLivePrices(83000001, fetchFn, NOW);
    expect(urls[0]).toContain("where=id%3D83000001");
    expect(out.found).toBe(true);
    const gazole = out.prix.find((p) => p.carburant === "Gazole");
    expect(gazole).toMatchObject({ prixEuroLitre: 1.659, ageHeures: 2, perime: false, enRupture: false });
    expect(out.prix.find((p) => p.carburant === "E10")?.perime).toBe(true);
    expect(out.prix.find((p) => p.carburant === "SP98")).toMatchObject({ prixEuroLitre: null, enRupture: true });
    expect(out.prix.find((p) => p.carburant === "E85")).toBeUndefined();
  });

  it("returns found=false for an unknown station", async () => {
    const { fetchFn } = fakeFetch({ results: [] });
    expect((await getLivePrices(1, fetchFn, NOW)).found).toBe(false);
  });

  it("throws a readable error when the service is down", async () => {
    const { fetchFn } = fakeFetch({}, 503);
    await expect(getLivePrices(1, fetchFn, NOW)).rejects.toThrow("HTTP 503");
  });
});

describe("geocodeAddress", () => {
  it("returns coordinates in latitude/longitude order with a confidence flag", async () => {
    const { fetchFn, urls } = fakeFetch({
      features: [
        { geometry: { coordinates: [5.93, 43.12] }, properties: { label: "Place de la Liberté 83000 Toulon", score: 0.92, postcode: "83000", city: "Toulon", citycode: "83137" } },
        { geometry: { coordinates: [6.1, 43.2] }, properties: { label: "Liberté 83400 Hyères", score: 0.31 } },
      ],
    });
    const out = await geocodeAddress("place de la liberté toulon", 2, fetchFn);
    expect(urls[0]).toContain("q=place%20de%20la%20libert%C3%A9%20toulon");
    expect(out.results[0]).toMatchObject({ latitude: 43.12, longitude: 5.93, codeInsee: "83137", incertain: false });
    expect(out.results[1]?.incertain).toBe(true);
  });

  it("returns found=false when nothing matches", async () => {
    const { fetchFn } = fakeFetch({ features: [] });
    expect((await geocodeAddress("zzzz", 3, fetchFn)).found).toBe(false);
  });
});
