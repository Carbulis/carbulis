import { timingSafeEqual } from "node:crypto";
import type { Agent } from "@mastra/core/agent";
import type { Mastra } from "@mastra/core/mastra";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { askAgent, type AgentAnswer } from "../agents/ask.js";
import { REFUSAL_TEXT, screenQuestion, type TopicGuard } from "../lib/topic-guard.js";
import { monitoringInput } from "../workflows/collection-monitoring.js";
import { reviewDecision, weeklyReportInput } from "../workflows/weekly-client-report.js";

/**
 * Internal HTTP API of the Mastra server. Only the Carbulis API calls it (never the
 * browser, never the internet): every route except /health requires the shared token
 * MASTRA_INTERNAL_TOKEN. Mastra Studio is not exposed.
 */

export const askBody = z.object({
  question: z.string().trim().min(2).max(1000),
});

export interface ServerDeps {
  mastra: Mastra;
  token: string;
  ask?: (agent: Agent, question: string) => Promise<AgentAnswer>;
  /** Topic guard run before the agent. Production passes createTopicGuard(); the default is the deterministic layer only. */
  guard?: TopicGuard;
}

function sameToken(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Keeps only what the platform needs from a workflow result. */
function summarizeRun(runId: string, result: { status: string; [key: string]: unknown }) {
  if (result.status === "suspended") {
    const steps = (result.steps ?? {}) as Record<string, { status?: string; suspendPayload?: unknown }>;
    const waiting = Object.entries(steps).find(([, s]) => s.status === "suspended");
    return { runId, statut: "en_attente_validation" as const, etape: waiting?.[0] ?? null, brouillon: waiting?.[1].suspendPayload ?? null };
  }
  if (result.status === "success") return { runId, statut: "termine" as const, resultat: result.result };
  return { runId, statut: "echec" as const, erreur: result.error instanceof Error ? result.error.message : String(result.error ?? "erreur inconnue") };
}

export function createServer({ mastra, token, ask = askAgent, guard = async (q) => screenQuestion(q) }: ServerDeps) {
  if (token.length < 32) throw new Error("MASTRA_INTERNAL_TOKEN trop court (32 caractères minimum).");
  const app = new Hono();

  app.get("/health", (c) => c.json({ ok: true }));

  app.use("*", bodyLimit({ maxSize: 16 * 1024 }));
  app.use("*", async (c, next) => {
    if (c.req.path === "/health") return next();
    const header = c.req.header("authorization") ?? "";
    const given = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!sameToken(given, token)) return c.json({ error: "Accès refusé." }, 401);
    return next();
  });

  app.post("/agent/ask", async (c) => {
    const parsed = askBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Question invalide (2 à 1 000 caractères)." }, 400);
    try {
      const verdict = await guard(parsed.data.question);
      if (!verdict.allowed) {
        // Refused before any agent or tool runs: fixed text, no data read, nothing to bill beyond the filter.
        return c.json({ text: REFUSAL_TEXT, refused: true, reason: verdict.reason, toolCalls: [], budgetReached: false, usage: { inputTokens: 0, outputTokens: 0 }, costEur: 0, durationMs: 0 });
      }
      const answer = await ask(mastra.getAgent("supervisor"), parsed.data.question);
      return c.json(answer);
    } catch (error) {
      console.error("agent/ask failed", error);
      return c.json({ error: "L'agent n'a pas pu répondre. Réessayez plus tard." }, 502);
    }
  });

  app.post("/workflows/weekly-client-report", async (c) => {
    const parsed = weeklyReportInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Paramètres du rapport invalides.", details: parsed.error.issues }, 400);
    const run = await mastra.getWorkflow("weeklyClientReport").createRun();
    const result = await run.start({ inputData: parsed.data });
    return c.json(summarizeRun(run.runId, result));
  });

  app.post("/workflows/weekly-client-report/:runId/review", async (c) => {
    const parsed = reviewDecision.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Décision invalide.", details: parsed.error.issues }, 400);
    const runId = c.req.param("runId");
    const workflow = mastra.getWorkflow("weeklyClientReport");
    const run = await workflow.createRun({ runId });
    try {
      const result = await run.resume({ step: "human-review", resumeData: parsed.data });
      return c.json(summarizeRun(runId, result));
    } catch (error) {
      return c.json({ error: "Rapport introuvable ou déjà traité.", details: error instanceof Error ? error.message : String(error) }, 404);
    }
  });

  app.post("/workflows/collection-monitoring", async (c) => {
    const parsed = monitoringInput.safeParse((await c.req.json().catch(() => ({}))) ?? {});
    if (!parsed.success) return c.json({ error: "Paramètres invalides." }, 400);
    const run = await mastra.getWorkflow("collectionMonitoring").createRun();
    const result = await run.start({ inputData: parsed.data });
    return c.json(summarizeRun(run.runId, result));
  });

  return app;
}
