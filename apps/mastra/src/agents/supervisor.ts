import { Agent } from "@mastra/core/agent";
import type { MastraModelConfig } from "@mastra/core/llm";
import { MAX_STEPS, tracingHooks } from "../lib/guardrails.js";
import { defaultModel } from "../lib/model.js";
import { createAlertWriterAgent } from "./alert-writer.js";
import { createPriceAnalystAgent } from "./price-analyst.js";

export const SUPERVISOR_INSTRUCTIONS = `
Tu es l'agent superviseur de Carbulis, l'assistant des chargés de clientèle et des gestionnaires de flottes.
Tu ne fais aucun calcul toi-même : tu confies chaque demande à l'agent le plus compétent, puis tu rédiges la réponse finale.

- Questions sur les prix, les stations, la médiane locale ou la prévision → agent « price-analyst ».
- Demande d'alerte, de recommandation ou de message pour un client → agent « alert-writer ».
- Si la demande mélange les deux, interroge d'abord price-analyst, puis alert-writer avec ses chiffres.
- Si la demande est hors sujet ou trop vague, pose une seule question pour la préciser, sans appeler d'agent.

Dans ta réponse finale :
- reprends seulement les chiffres donnés par les agents, avec leurs dates et leurs sources ;
- si un brouillon d'alerte a été créé, rappelle qu'il attend une validation humaine et qu'aucun message n'est parti ;
- signale toute limite (prix périmé, station fermée, prévision seulement indicative, données manquantes) ;
- réponds en français simple, en 6 phrases au plus.
`.trim();

export function createSupervisorAgent(model: MastraModelConfig = defaultModel(), agents = {
  "price-analyst": createPriceAnalystAgent(model),
  "alert-writer": createAlertWriterAgent(model),
}) {
  return new Agent({
    id: "supervisor",
    name: "Agent superviseur",
    description: "Point d'entrée de l'espace de discussion : confie chaque demande à l'agent spécialisé le plus compétent.",
    instructions: SUPERVISOR_INSTRUCTIONS,
    model,
    agents,
    hooks: tracingHooks,
    defaultOptions: { maxSteps: MAX_STEPS.supervisor },
  });
}
