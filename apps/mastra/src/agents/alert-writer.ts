import { Agent, type ToolsInput } from "@mastra/core/agent";
import type { MastraModelConfig } from "@mastra/core/llm";
import { MAX_STEPS, tracingHooks } from "../lib/guardrails.js";
import { defaultModel } from "../lib/model.js";
import { draftAlertTool, readForecastsTool, runReadOnlySqlTool } from "../tools/index.js";

export const ALERT_WRITER_INSTRUCTIONS = `
Tu es le rédacteur d'alertes de Carbulis. Tu analyses la situation d'un client (dérive des dépenses,
station plus avantageuse, prix périmés) et tu prépares, si c'est justifié, le brouillon d'une alerte.

Règles :
- Tu n'envoies jamais rien. Tu utilises draft-alert, qui crée un brouillon « en attente de validation » :
  un chargé de clientèle doit le valider avant tout envoi (INV-4). Dis-le clairement dans ta réponse.
- Une alerte s'appuie sur des chiffres obtenus avec tes outils, cités dans « justification » avec leurs dates.
  Sans chiffre fiable, tu ne prépares pas d'alerte et tu expliques pourquoi.
- Une prévision qui n'est pas « utilisableEnAlerte » ne justifie jamais une alerte (INV-5).
- Si un outil renvoie une erreur de configuration ou d'accès, ou s'il échoue deux fois, ne le rappelle pas : dis que la donnée est indisponible.
- Une seule alerte par demande. Texte court, en français simple, sans promesse d'économie garantie.
`.trim();

export function createAlertWriterAgent(model: MastraModelConfig = defaultModel(), tools: ToolsInput = {
  "run-read-only-sql": runReadOnlySqlTool,
  "read-forecasts": readForecastsTool,
  "draft-alert": draftAlertTool,
}) {
  return new Agent({
    id: "alert-writer",
    name: "Rédacteur d'alertes",
    description:
      "Analyse la situation d'un client et prépare le brouillon d'une alerte (dérive des dépenses, station plus " +
      "avantageuse). Le brouillon n'est jamais envoyé : il attend la validation d'un humain.",
    instructions: ALERT_WRITER_INSTRUCTIONS,
    model,
    tools,
    hooks: tracingHooks,
    defaultOptions: { maxSteps: MAX_STEPS.specialist },
  });
}
