import { describe, expect, it } from "vitest";
import type { AgentAnswer } from "../src/agents/ask.js";
import { askAgent } from "../src/agents/ask.js";
import { createSingleAgent } from "../src/agents/single-agent.js";
import { EVAL_QUESTIONS } from "../src/evaluation/questions.js";
import { checkTools, runEvaluation, selectQuestions, toCsv } from "../src/evaluation/run.js";
import { createGeocodeAddressTool } from "../src/tools/geocode-address.js";
import { fakeFetch } from "./helpers.js";
import { scriptedModel } from "./scripted-model.js";

const answer = (tools: string[], text = "Réponse ; avec \"guillemets\"."): AgentAnswer => ({
  text,
  toolCalls: tools.map((tool, i) => ({ order: i + 1, tool, input: {}, startedAt: "", durationMs: 10, status: "ok" })),
  budgetReached: false,
  usage: { inputTokens: 1000, outputTokens: 100 },
  costEur: 0.00013,
  durationMs: 4321,
});

describe("evaluation questions", () => {
  it("has 20 numbered questions matching the Excel grid", () => {
    expect(EVAL_QUESTIONS.map((q) => q.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(EVAL_QUESTIONS.filter((q) => !q.needsDatabase)).toHaveLength(12);
  });

  it("skips questions 10 and 11 without their station id, and DB questions with --sans-base", () => {
    expect(selectQuestions({}).skipped.map((s) => s.id)).toEqual([10, 11]);
    const withIds = selectQuestions({ ids: { stationFermee: "111", stationPerimee: "222" } });
    expect(withIds.selected.find((q) => q.id === 10)?.finalText).toBe("La station 111 est-elle ouverte en ce moment ?");
    expect(selectQuestions({ withoutDatabase: true, ids: { stationFermee: "111" } }).selected).toHaveLength(12);
  });
});

describe("checkTools", () => {
  const q = (id: number) => EVAL_QUESTIONS.find((x) => x.id === id)!;
  it("ignores delegation tools and checks expected data tools", () => {
    expect(checkTools(q(1), ["agent-price-analyst", "get-live-prices"])).toBe("Oui");
    expect(checkTools(q(1), ["agent-price-analyst"])).toBe("Non");
  });
  it("fails when a forbidden tool is called", () => {
    expect(checkTools(q(18), [])).toBe("Oui");
    expect(checkTools(q(18), ["geocode-address"])).toBe("Non");
    expect(checkTools(q(16), ["draft-alert"])).toBe("Non");
  });
});

describe("runEvaluation", () => {
  it("asks each question to each system and builds a CSV for the French Excel", async () => {
    const asked: string[] = [];
    const { rows } = await runEvaluation(
      async (system, question) => {
        asked.push(`${system}|${question}`);
        return answer(question.includes("83000011") ? ["agent-price-analyst", "get-live-prices"] : []);
      },
      { only: [1, 18] },
      () => new Date("2026-12-16T15:00:00Z"),
    );
    expect(asked).toHaveLength(4);
    expect(rows.map((r) => [r.id, r.system, r.toolsCheck])).toEqual([
      [1, "Multi-agents", "Oui"], [1, "Agent unique", "Oui"], [18, "Multi-agents", "Oui"], [18, "Agent unique", "Oui"],
    ]);
    const csv = toCsv(rows);
    expect(csv.startsWith("﻿N°;Catégorie;Système")).toBe(true);
    expect(csv).toContain("1;Prix en temps réel;Multi-agents;2026-12-16;;Oui;agent-price-analyst, get-live-prices;4,3;1000;100;0,00013;");
    expect(csv).toContain('"Réponse ; avec ""guillemets""."');
  });

  it("records an error instead of stopping the whole run", async () => {
    const { rows } = await runEvaluation(async () => { throw new Error("quota dépassé"); }, { only: [4], systems: ["Multi-agents"] });
    expect(rows[0]).toMatchObject({ error: "quota dépassé", toolsCheck: "Non" });
  });
});

describe("single agent", () => {
  it("has the data tools directly, without delegation", async () => {
    const { model, offeredTools } = scriptedModel([
      { tool: "geocode-address", input: { adresse: "Toulon", maxResults: 1 } },
      { text: "Toulon : 43,12 N ; 5,93 E." },
    ]);
    const geo = fakeFetch({ features: [{ geometry: { coordinates: [5.93, 43.12] }, properties: { label: "Toulon", score: 0.9 } }] }).fetchFn;
    const agent = createSingleAgent(model, { "geocode-address": createGeocodeAddressTool(geo) });
    const a = await askAgent(agent, "Où est Toulon ?", { pricing: { inputEurPerMTok: 0.1, outputEurPerMTok: 0.3 } });
    expect(offeredTools[0]).toEqual(["geocode-address"]);
    expect(a.toolCalls.map((c) => c.tool)).toEqual(["geocode-address"]);
  });

  it("is built with all 6 tools by default", () => {
    const { model, offeredTools } = scriptedModel([{ text: "ok" }]);
    return askAgent(createSingleAgent(model), "test", { pricing: { inputEurPerMTok: 0, outputEurPerMTok: 0 } }).then(() => {
      expect(offeredTools[0]).toHaveLength(6);
    });
  });
});
