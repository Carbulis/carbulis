import { describe, expect, it } from "vitest";
import type { ReadOnlyDb } from "../src/lib/db.js";
import { createCarbulisMastra } from "../src/index.js";
import { createServer } from "../src/server/app.js";
import { createCollectionMonitoringWorkflow } from "../src/workflows/collection-monitoring.js";
import { createWeeklyClientReportWorkflow } from "../src/workflows/weekly-client-report.js";

const TOKEN = "t".repeat(40);
const db: ReadOnlyDb = {
  async query<T extends Record<string, unknown>>(sql: string) {
    if (sql.includes("percentile_cont")) return [{ mediane_semaine: "1.659", mediane_precedente: "1.684", nb_releves: "100", nb_stations: "20" }] as unknown as T[];
    if (sql.includes("FROM prevision")) throw Object.assign(new Error("no table"), { code: "42P01" });
    if (sql.includes("collecte_api")) return [{ nb_collectes: "48", nb_echecs: "0", nb_partiels: "0", lignes_inserees: "900", derniere_reussite: new Date().toISOString(), dernier_message_erreur: null, dernier_prix_publie: new Date().toISOString() }] as unknown as T[];
    return [];
  },
};

function makeApp() {
  const mastra = createCarbulisMastra({
    workflows: {
      weeklyReport: createWeeklyClientReportWorkflow(() => db),
      monitoring: createCollectionMonitoringWorkflow(() => db),
    },
  });
  const asked: string[] = [];
  const app = createServer({
    mastra,
    token: TOKEN,
    ask: async (_agent, question) => {
      asked.push(question);
      return { text: "Réponse.", toolCalls: [], budgetReached: false, usage: { inputTokens: 1, outputTokens: 1 }, costEur: 0, durationMs: 1 };
    },
  });
  return { app, asked };
}

const auth = { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" };
const post = (app: ReturnType<typeof makeApp>["app"], path: string, body: unknown, headers: Record<string, string> = auth) =>
  app.request(path, { method: "POST", headers, body: JSON.stringify(body) });

describe("Mastra server", () => {
  it("answers /health without a token", async () => {
    const res = await makeApp().app.request("/health");
    expect(res.status).toBe(200);
  });

  it("refuses every other route without the right token", async () => {
    const { app, asked } = makeApp();
    expect((await post(app, "/agent/ask", { question: "Bonjour" }, { "content-type": "application/json" })).status).toBe(401);
    expect((await post(app, "/agent/ask", { question: "Bonjour" }, { authorization: "Bearer mauvais", "content-type": "application/json" })).status).toBe(401);
    expect(asked).toHaveLength(0);
  });

  it("refuses a short token at startup", () => {
    expect(() => createServer({ mastra: createCarbulisMastra(), token: "court" })).toThrow("32");
  });

  it("forwards a valid question to the supervisor and validates the input", async () => {
    const { app, asked } = makeApp();
    const ok = await post(app, "/agent/ask", { question: "Prix du gazole à Toulon ?" });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ text: "Réponse." });
    expect(asked).toEqual(["Prix du gazole à Toulon ?"]);
    expect((await post(app, "/agent/ask", { question: "" })).status).toBe(400);
    expect((await post(app, "/agent/ask", { question: "x".repeat(2000) })).status).toBe(400);
  });

  it("starts a weekly report, returns the draft waiting for validation, then applies the review", async () => {
    const { app } = makeApp();
    const started = await post(app, "/workflows/weekly-client-report", { clientId: "c1", codeDepartement: "83", carburant: "Gazole", semaineDu: "2026-12-07" });
    const draft = (await started.json()) as { runId: string; statut: string; etape: string; brouillon: { texte: string } };
    expect(draft).toMatchObject({ statut: "en_attente_validation", etape: "human-review" });
    expect(draft.brouillon.texte).toContain("1,659 €/L");

    const reviewed = await post(app, `/workflows/weekly-client-report/${draft.runId}/review`, { decision: "valider", relecteur: "Flora" });
    expect(await reviewed.json()).toMatchObject({ statut: "termine", resultat: { statut: "valide", envoye: false, relecteur: "Flora" } });
  });

  it("rejects an invalid review decision", async () => {
    const { app } = makeApp();
    expect((await post(app, "/workflows/weekly-client-report/abc/review", { decision: "envoyer", relecteur: "x" })).status).toBe(400);
  });

  it("runs the collection monitoring", async () => {
    const { app } = makeApp();
    const res = await post(app, "/workflows/collection-monitoring", {});
    expect(await res.json()).toMatchObject({ statut: "termine", resultat: { niveau: "ok" } });
  });
});
