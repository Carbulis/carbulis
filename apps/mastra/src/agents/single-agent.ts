import { Agent, type ToolsInput } from "@mastra/core/agent";
import type { MastraModelConfig } from "@mastra/core/llm";
import { agentDefaults, MAX_STEPS, tracingHooks } from "../lib/guardrails.js";
import { defaultModel } from "../lib/model.js";
import { carbulisTools } from "../tools/index.js";
import { ALERT_WRITER_INSTRUCTIONS } from "./alert-writer.js";
import { PRICE_ANALYST_INSTRUCTIONS } from "./price-analyst.js";

/**
 * Single agent with all 6 tools, used ONLY as the comparison point of the evaluation
 * (single agent vs multi-agent system). Same rules as the specialists, merged.
 */
export const SINGLE_AGENT_INSTRUCTIONS = `
Tu es l'assistant de Carbulis (écrit exactement « Carbulis ») pour les chargés de clientèle et les gestionnaires
de flottes. Tu vouvoies l'utilisateur. Tu fais seul les deux métiers ci-dessous avec tes 6 outils.
Si la demande n'a aucun lien avec les carburants, les stations, les lieux ou les clients, recentre poliment sans appeler d'outil.

--- Métier 1 : analyse des prix ---
${PRICE_ANALYST_INSTRUCTIONS}

--- Métier 2 : alertes clients ---
${ALERT_WRITER_INSTRUCTIONS}
`.trim();

export function createSingleAgent(model: MastraModelConfig = defaultModel(), tools: ToolsInput = carbulisTools) {
  return new Agent({
    id: "single-agent",
    name: "Agent unique (évaluation)",
    description: "Agent unique doté des 6 outils, pour comparer avec le système à plusieurs agents.",
    instructions: SINGLE_AGENT_INSTRUCTIONS,
    model,
    tools,
    hooks: tracingHooks,
    // Same total budget as supervisor + one specialist.
    defaultOptions: agentDefaults(MAX_STEPS.supervisor + MAX_STEPS.specialist),
  });
}
