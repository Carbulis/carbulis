import { Mastra } from "@mastra/core/mastra";
import { InMemoryStore } from "@mastra/core/storage";
import { createSupervisorAgent } from "./agents/supervisor.js";
import { createCollectionMonitoringWorkflow } from "./workflows/collection-monitoring.js";
import { createWeeklyClientReportWorkflow } from "./workflows/weekly-client-report.js";

export { askAgent, type AgentAnswer } from "./agents/ask.js";
export { createAlertWriterAgent } from "./agents/alert-writer.js";
export { createPriceAnalystAgent } from "./agents/price-analyst.js";
export { createSupervisorAgent } from "./agents/supervisor.js";
export { carbulisTools } from "./tools/index.js";
export { createCollectionMonitoringWorkflow } from "./workflows/collection-monitoring.js";
export { createWeeklyClientReportWorkflow } from "./workflows/weekly-client-report.js";

/**
 * Builds the Mastra instance: the supervisor (with its two specialists) and the two workflows.
 * Storage keeps the state of paused workflows. IN MEMORY for now: a paused report is
 * lost if the server restarts. A persistent store needs a database account allowed to
 * write, which the agents do not have (INV-3): to decide with the team.
 */
export function createCarbulisMastra(options: { workflows?: Parameters<typeof buildWorkflows>[0] } = {}) {
  return new Mastra({
    agents: { supervisor: createSupervisorAgent() },
    workflows: buildWorkflows(options.workflows),
    storage: new InMemoryStore(),
  });
}

function buildWorkflows(deps: { weeklyReport?: ReturnType<typeof createWeeklyClientReportWorkflow>; monitoring?: ReturnType<typeof createCollectionMonitoringWorkflow> } = {}) {
  return {
    weeklyClientReport: deps.weeklyReport ?? createWeeklyClientReportWorkflow(),
    collectionMonitoring: deps.monitoring ?? createCollectionMonitoringWorkflow(),
  };
}
