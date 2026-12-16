import { describe, expect, it } from "vitest";
import { askAgent } from "../src/agents/ask.js";
import { createAlertWriterAgent } from "../src/agents/alert-writer.js";
import { createPriceAnalystAgent } from "../src/agents/price-analyst.js";
import { createSupervisorAgent } from "../src/agents/supervisor.js";
import { costInEuros, ToolCallTracer } from "../src/lib/guardrails.js";
import { createDraftAlertTool } from "../src/tools/draft-alert.js";
import { createGeocodeAddressTool } from "../src/tools/geocode-address.js";
import { fakeFetch } from "./helpers.js";
import { scriptedModel } from "./scripted-model.js";

const PRICING = { inputEurPerMTok: 0.1, outputEurPerMTok: 0.3 };

const geocodeFetch = () =>
  fakeFetch({ features: [{ geometry: { coordinates: [5.93, 43.12] }, properties: { label: "Toulon", score: 0.9 } }] }).fetchFn;

describe("price analyst agent", () => {
  it("calls its tools, then answers; every call is traced with tokens and cost", async () => {
    const { model, offeredTools } = scriptedModel([
      { tool: "geocode-address", input: { adresse: "Place de la Liberté, Toulon", maxResults: 1 } },
      { text: "Place de la Liberté se trouve à 43,12 N ; 5,93 E (source : Géoplateforme)." },
    ]);
    const agent = createPriceAnalystAgent(model, { "geocode-address": createGeocodeAddressTool(geocodeFetch()) });

    const answer = await askAgent(agent, "Où est la place de la Liberté à Toulon ?", { pricing: PRICING });

    expect(offeredTools[0]).toContain("geocode-address");
    expect(answer.text).toContain("43,12");
    expect(answer.toolCalls).toHaveLength(1);
    expect(answer.toolCalls[0]).toMatchObject({ tool: "geocode-address", status: "ok" });
    expect(answer.toolCalls[0]?.outputPreview).toContain("43.12");
    expect(answer.usage).toEqual({ inputTokens: 200, outputTokens: 40 });
    expect(answer.costEur).toBeCloseTo(costInEuros({ inputTokens: 200, outputTokens: 40 }, PRICING));
  });

  it("stops calling tools beyond the per-question budget", async () => {
    const { model } = scriptedModel([
      { tool: "geocode-address", input: { adresse: "Toulon", maxResults: 1 } },
      { tool: "geocode-address", input: { adresse: "Hyères", maxResults: 1 } },
      { text: "Je réponds avec ce que j'ai." },
    ]);
    const agent = createPriceAnalystAgent(model, { "geocode-address": createGeocodeAddressTool(geocodeFetch()) });

    const answer = await askAgent(agent, "Deux adresses", { pricing: PRICING, maxToolCalls: 1 });

    expect(answer.budgetReached).toBe(true);
    expect(answer.toolCalls.map((c) => c.status)).toEqual(["ok", "blocked"]);
  });
});

describe("alert writer agent", () => {
  it("can only draft an alert, which stays pending human validation", async () => {
    const { model, offeredTools } = scriptedModel([
      {
        tool: "draft-alert",
        input: {
          clientId: "c1", type: "derive_depenses", titre: "Dépenses en hausse",
          message: "Vos dépenses de gazole ont augmenté de 8 % ce mois-ci.",
          justification: "Prix moyen payé 1,78 €/L contre médiane locale 1,65 €/L au 16/12/2026.",
          outilsUtilises: ["run-read-only-sql"],
        },
      },
      { text: "Brouillon créé, en attente de validation humaine : aucun message n'est parti." },
    ]);
    const agent = createAlertWriterAgent(model, { "draft-alert": createDraftAlertTool() });

    const answer = await askAgent(agent, "Prépare une alerte pour le client c1", { pricing: PRICING });

    expect(offeredTools[0]).toEqual(["draft-alert"]);
    expect(answer.toolCalls[0]?.outputPreview).toContain("en_attente_validation");
    expect(answer.toolCalls[0]?.outputPreview).toContain('"envoye":false');
  });
});

describe("supervisor agent", () => {
  it("has no data tool of its own: it can only delegate to the two specialists", async () => {
    const { model, offeredTools } = scriptedModel([{ text: "Pouvez-vous préciser la commune ?" }]);
    const supervisor = createSupervisorAgent(model, {
      "price-analyst": createPriceAnalystAgent(model, {}),
      "alert-writer": createAlertWriterAgent(model, {}),
    });

    const answer = await askAgent(supervisor, "Bonjour", { pricing: PRICING });

    expect(answer.text).toContain("préciser");
    const offered = offeredTools[0] ?? [];
    expect(offered).toHaveLength(2);
    expect(offered.some((name) => name.includes("price-analyst") || name.includes("priceAnalyst"))).toBe(true);
    expect(offered.some((name) => name.includes("alert-writer") || name.includes("alertWriter"))).toBe(true);
  });
});

describe("supervisor delegation", () => {
  it("delegates to the price analyst and the trace includes the specialist's own tool calls", async () => {
    // One script shared by the supervisor and the specialist, played in call order.
    const { model } = scriptedModel([
      { tool: "agent-price-analyst", input: { prompt: "Coordonnées de la place de la Liberté à Toulon ?" } },
      { tool: "geocode-address", input: { adresse: "Place de la Liberté, Toulon", maxResults: 1 } },
      { text: "43,12 N ; 5,93 E (Géoplateforme)." },
      { text: "La place de la Liberté est à 43,12 N ; 5,93 E (source : Géoplateforme)." },
    ]);
    const supervisor = createSupervisorAgent(model, {
      "price-analyst": createPriceAnalystAgent(model, { "geocode-address": createGeocodeAddressTool(geocodeFetch()) }),
      "alert-writer": createAlertWriterAgent(model, {}),
    });

    const answer = await askAgent(supervisor, "Où est la place de la Liberté à Toulon ?", { pricing: PRICING });

    expect(answer.text).toContain("43,12");
    expect(answer.toolCalls.map((c) => c.tool)).toEqual(expect.arrayContaining(["agent-price-analyst", "geocode-address"]));
    // 4 model calls of 100 + 20 tokens: 2 by the supervisor AND 2 by the specialist.
    expect(answer.usage).toEqual({ inputTokens: 400, outputTokens: 80 });
    expect(answer.toolCalls.every((c) => c.status === "ok")).toBe(true);
  });
});

describe("ToolCallTracer", () => {
  it("records duration and errors", async () => {
    let t = 1000;
    const tracer = new ToolCallTracer(5, () => t);
    tracer.hooks.beforeToolCall?.({ toolName: "x", input: {}, context: {} });
    t = 1250;
    tracer.hooks.afterToolCall?.({ toolName: "x", input: {}, context: {}, error: new Error("boom") });
    expect(tracer.calls[0]).toMatchObject({ durationMs: 250, status: "error", error: "boom" });
  });
});

describe("retry guard", () => {
  it("blocks a tool after a configuration error instead of letting the agent retry it", () => {
    const tracer = new ToolCallTracer();
    const call = (error?: Error) => {
      const before = tracer.hooks.beforeToolCall?.({ toolName: "find-nearby-stations", input: {}, context: {} });
      if (!before) tracer.hooks.afterToolCall?.({ toolName: "find-nearby-stations", input: {}, context: {}, error });
      return before;
    };
    expect(call(new Error("Variable MASTRA_DATABASE_URL_LECTURE absente : compte en lecture seule non configuré."))).toBeUndefined();
    const blocked = call();
    expect(blocked).toMatchObject({ proceed: false });
    expect(tracer.calls.map((c) => c.status)).toEqual(["error", "blocked"]);
  });

  it("allows one retry after a transient error, then blocks", () => {
    const tracer = new ToolCallTracer();
    const hooks = tracer.hooks;
    for (let i = 0; i < 2; i++) {
      expect(hooks.beforeToolCall?.({ toolName: "get-live-prices", input: {}, context: {} })).toBeUndefined();
      hooks.afterToolCall?.({ toolName: "get-live-prices", input: {}, context: {}, error: new Error("Service indisponible (HTTP 503).") });
    }
    expect(hooks.beforeToolCall?.({ toolName: "get-live-prices", input: {}, context: {} })).toMatchObject({ proceed: false });
  });
});
