import { describe, expect, it } from "vitest";
import { Mastra } from "@mastra/core/mastra";
import { InMemoryStore } from "@mastra/core/storage";
import type { ReadOnlyDb } from "../src/lib/db.js";
import { assessCollection, createCollectionMonitoringWorkflow } from "../src/workflows/collection-monitoring.js";
import { createWeeklyClientReportWorkflow, writeWeeklyReport } from "../src/workflows/weekly-client-report.js";

/** Fake DB answering by query content: market figures, forecasts or collection log. */
function routedDb(routes: { market?: Record<string, unknown>; forecast?: Record<string, unknown>[] | Error; log?: Record<string, unknown> }): ReadOnlyDb {
  return {
    async query<T extends Record<string, unknown>>(sql: string) {
      if (sql.includes("percentile_cont")) return [routes.market ?? {}] as T[];
      if (sql.includes("FROM prevision")) {
        if (routes.forecast instanceof Error) throw routes.forecast;
        return (routes.forecast ?? []) as T[];
      }
      if (sql.includes("collecte_api")) return [routes.log ?? {}] as T[];
      return [] as T[];
    },
  };
}

/** Registers the workflow on a Mastra instance with storage, needed to resume after a pause. */
function withStorage(workflow: ReturnType<typeof createWeeklyClientReportWorkflow>) {
  return new Mastra({ workflows: { weeklyClientReport: workflow }, storage: new InMemoryStore(), logger: false }).getWorkflow("weeklyClientReport");
}

const INPUT = { clientId: "c1", codeDepartement: "83", carburant: "Gazole" as const, semaineDu: "2026-12-07" };
const MARKET = { mediane_semaine: "1.659", mediane_precedente: "1.684", nb_releves: "1520", nb_stations: "212" };
const NO_FORECAST_TABLE = Object.assign(new Error("relation does not exist"), { code: "42P01" });

describe("weekly-client-report workflow", () => {
  it("drafts the report, pauses for human review, then records an approval without sending", async () => {
    const workflow = withStorage(createWeeklyClientReportWorkflow(() => routedDb({ market: MARKET, forecast: NO_FORECAST_TABLE })));
    const run = await workflow.createRun();

    const first = await run.start({ inputData: INPUT });
    expect(first.status).toBe("suspended");
    const paused = JSON.stringify(first);
    expect(paused).toContain("1,659 €/L");
    expect(paused).toContain("en baisse de 2,5 centime(s)");
    expect(paused).toContain("OQ-1");

    const final = await run.resume({ step: "human-review", resumeData: { decision: "valider", relecteur: "Chargée de clientèle" } });
    expect(final.status).toBe("success");
    if (final.status !== "success") return;
    expect(final.result).toMatchObject({ statut: "valide", envoye: false, relecteur: "Chargée de clientèle" });
    expect(final.result.texteFinal).toContain("1,659 €/L");
  });

  it("keeps the edited text, or nothing when refused", async () => {
    const make = () => withStorage(createWeeklyClientReportWorkflow(() => routedDb({ market: MARKET, forecast: NO_FORECAST_TABLE })));

    const editRun = await make().createRun();
    await editRun.start({ inputData: INPUT });
    const edited = await editRun.resume({ step: "human-review", resumeData: { decision: "modifier", relecteur: "R", texteModifie: "Texte revu." } });
    expect(edited.status === "success" && edited.result.texteFinal).toBe("Texte revu.");

    const refuseRun = await make().createRun();
    await refuseRun.start({ inputData: INPUT });
    const refused = await refuseRun.resume({ step: "human-review", resumeData: { decision: "refuser", relecteur: "R", note: "Chiffres à revoir" } });
    expect(refused.status === "success" && refused.result).toMatchObject({ statut: "refuse", texteFinal: null, envoye: false });
  });

  it("never states figures that are missing", () => {
    const report = writeWeeklyReport({
      ...INPUT,
      marche: { medianeSemaine: null, medianeSemainePrecedente: null, variationCentimes: null, nbReleves: 0, nbStations: 0 },
      prevision: { disponible: false, perimetre: "France entière", carburant: "Gazole", dateCalcul: null, tendance: null, confiance: null, nbJoursUtilises: null, utilisableEnAlerte: false, avertissement: "Prévisions pas encore calculées.", points: [] },
    });
    expect(report.texte).toContain("Aucun prix");
    expect(report.texte).not.toMatch(/€\/L/);
    expect(report.limites).toContain("Prévisions pas encore calculées.");
  });

  it("only shows a high-confidence forecast (INV-5, provisional rule)", () => {
    const base = { ...INPUT, marche: { medianeSemaine: 1.7, medianeSemainePrecedente: 1.7, variationCentimes: 0, nbReleves: 10, nbStations: 3 } };
    const prev = { disponible: true, perimetre: "France entière" as const, carburant: "Gazole" as const, dateCalcul: "2026-12-14", tendance: "baisse" as const, nbJoursUtilises: 14, avertissement: null, points: [{ date: "2026-12-21", prixPrevuEuroLitre: 1.68, basEuroLitre: 1.66, hautEuroLitre: 1.7 }] };
    expect(writeWeeklyReport({ ...base, prevision: { ...prev, confiance: "élevée" as const, utilisableEnAlerte: true } }).texte).toContain("Prévision Carbulis");
    const bad = writeWeeklyReport({ ...base, prevision: { ...prev, confiance: "moyenne" as const, utilisableEnAlerte: false } });
    expect(bad.texte).not.toContain("Prévision");
    expect(bad.limites.join(" ")).toContain("INV-5");
  });
});

describe("collection-monitoring workflow", () => {
  const NOW = new Date("2026-12-16T12:00:00Z");
  const healthy = { nbCollectes24h: 48, nbEchecs24h: 1, nbPartiels24h: 0, lignesInserees24h: 9000, derniereReussite: "2026-12-16T11:45:00Z", dernierMessageErreur: "timeout", dernierPrixPublie: "2026-12-16T11:40:00Z" };

  it("reports ok when the collection runs as expected", () => {
    expect(assessCollection(healthy, 30, NOW).niveau).toBe("ok");
  });

  it("is critical when no collection succeeded recently", () => {
    const out = assessCollection({ ...healthy, derniereReussite: "2026-12-16T09:00:00Z" }, 30, NOW);
    expect(out.niveau).toBe("critique");
    expect(out.constats[0]).toContain("180 min");
    expect(assessCollection({ ...healthy, derniereReussite: null }, 30, NOW).niveau).toBe("critique");
  });

  it("warns on many failures or when nothing new is inserted", () => {
    expect(assessCollection({ ...healthy, nbEchecs24h: 20 }, 30, NOW).niveau).toBe("attention");
    const stale = assessCollection({ ...healthy, lignesInserees24h: 0 }, 30, NOW);
    expect(stale.niveau).toBe("attention");
    expect(stale.constats.join(" ")).toContain("RISQUE-2");
  });

  it("runs end to end on the collection log", async () => {
    const log = { nb_collectes: "48", nb_echecs: "0", nb_partiels: "1", lignes_inserees: "8800", derniere_reussite: "2026-12-16T11:50:00Z", dernier_message_erreur: null, dernier_prix_publie: "2026-12-16T11:48:00Z" };
    const workflow = createCollectionMonitoringWorkflow(() => routedDb({ log }), () => NOW);
    const result = await (await workflow.createRun()).start({ inputData: { intervalleAttenduMinutes: 30 } });
    expect(result.status).toBe("success");
    expect(result.status === "success" && result.result).toMatchObject({ niveau: "ok", chiffres: { nbCollectes24h: 48, lignesInserees24h: 8800 } });
  });
});

describe("createCarbulisMastra", () => {
  it("registers the supervisor and the two workflows", async () => {
    const { createCarbulisMastra } = await import("../src/index.js");
    const mastra = createCarbulisMastra();
    expect(mastra.getAgent("supervisor")).toBeDefined();
    expect(mastra.getWorkflow("weeklyClientReport")).toBeDefined();
    expect(mastra.getWorkflow("collectionMonitoring")).toBeDefined();
  });
});
