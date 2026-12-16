import { describe, expect, it } from "vitest";
import { openingStatus, parisClock } from "../src/lib/opening-hours.js";
import { getLivePrices } from "../src/tools/get-live-prices.js";
import { fakeFetch } from "./helpers.js";

// Wednesday 16/12/2026 at 15:00 in Paris (UTC+1) = 14:00 UTC.
const WED_15H = new Date("2026-12-16T14:00:00Z");
const WED_21H = new Date("2026-12-16T20:00:00Z");

const day = (id: number, ferme: string, horaire?: unknown) => ({ "@id": String(id), "@nom": "x", "@ferme": ferme, ...(horaire ? { horaire } : {}) });
const week = (wednesday: object) => JSON.stringify({ "@automate-24-24": "", jour: [1, 2, 4, 5, 6, 7].map((i) => day(i, "")).concat([wednesday as never]) });

describe("parisClock", () => {
  it("uses Paris time, not UTC", () => {
    expect(parisClock(WED_15H)).toEqual({ weekday: 3, minutes: 15 * 60 });
    expect(parisClock(new Date("2026-12-16T23:30:00Z"))).toEqual({ weekday: 4, minutes: 30 });
  });
});

describe("openingStatus", () => {
  it("reports unknown hours instead of guessing", () => {
    const s = openingStatus(null, "Non", WED_15H);
    expect(s).toMatchObject({ horairesConnus: false, ouverteMaintenant: null });
    expect(s.remarque).toContain("fermetures temporaires");
  });

  it("reads a day closed in the published schedule", () => {
    expect(openingStatus(week(day(3, "1")), "Non", WED_15H)).toMatchObject({ fermeeAujourdhui: true, ouverteMaintenant: false });
  });

  it("does not call closed a station marked closed but with a 24/7 payment machine (real case: station 5100009)", () => {
    const allClosedAutomate = JSON.stringify({ "@automate-24-24": "1", jour: [1, 2, 3, 4, 5, 6, 7].map((i) => day(i, "1")) });
    const s = openingStatus(allClosedAutomate, "Oui", WED_15H);
    expect(s).toMatchObject({ fermeeAujourdhui: true, ouverteMaintenant: null, automatePaiement24h: true });
    expect(s.remarque).toContain("automate");
  });

  it("checks the current time against one or two slots", () => {
    const twoSlots = week(day(3, "", [{ "@ouverture": "07.00", "@fermeture": "12.00" }, { "@ouverture": "14.00", "@fermeture": "19.30" }]));
    expect(openingStatus(twoSlots, "Non", WED_15H)).toMatchObject({ ouverteMaintenant: true, creneauxAujourdhui: ["07.00-12.00", "14.00-19.30"] });
    expect(openingStatus(twoSlots, "Non", WED_21H).ouverteMaintenant).toBe(false);
  });

  it("treats 00.00-00.00 as the whole day (real format of the feed)", () => {
    const allDay = week(day(3, "", { "@ouverture": "00.00", "@fermeture": "00.00" }));
    expect(openingStatus(allDay, "Oui", WED_21H)).toMatchObject({ ouverteMaintenant: true, automatePaiement24h: true });
  });

  it("handles a slot that closes after midnight", () => {
    const night = week(day(3, "", { "@ouverture": "18.00", "@fermeture": "02.00" }));
    expect(openingStatus(night, "Non", WED_21H).ouverteMaintenant).toBe(true);
    expect(openingStatus(night, "Non", WED_15H).ouverteMaintenant).toBe(false);
  });

  it("does not claim open when the day has no hours", () => {
    expect(openingStatus(week(day(3, "")), "Oui", WED_15H)).toMatchObject({ fermeeAujourdhui: false, ouverteMaintenant: null });
  });
});

describe("getLivePrices with opening hours", () => {
  it("adds today's opening status to the prices", async () => {
    const { fetchFn } = fakeFetch({
      results: [{ id: 83590001, ville: "Gonfaron", cp: "83590", gazole_prix: 1.8, gazole_maj: "2026-12-16T08:00:00+00:00", horaires: week(day(3, "1")), horaires_automate_24_24: "Non" }],
    });
    const out = await getLivePrices(83590001, fetchFn, WED_15H);
    expect(out.horaires).toMatchObject({ horairesConnus: true, fermeeAujourdhui: true, ouverteMaintenant: false });
  });
});
