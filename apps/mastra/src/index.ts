import { Mastra } from "@mastra/core/mastra";
import { createSupervisorAgent } from "./agents/supervisor.js";

export { askAgent, type AgentAnswer } from "./agents/ask.js";
export { createAlertWriterAgent } from "./agents/alert-writer.js";
export { createPriceAnalystAgent } from "./agents/price-analyst.js";
export { createSupervisorAgent } from "./agents/supervisor.js";
export { carbulisTools } from "./tools/index.js";

/** Builds the Mastra instance with the supervisor and its two specialists. */
export function createCarbulisMastra() {
  const supervisor = createSupervisorAgent();
  return new Mastra({ agents: { supervisor } });
}
