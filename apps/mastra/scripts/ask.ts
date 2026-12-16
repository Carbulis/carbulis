/**
 * Asks one question to the supervisor agent from the terminal.
 * Usage: pnpm ask "Quel est le prix du gazole à la station 83000011 ?"
 * Needs LLM_API_KEY in apps/mastra/.env (never committed).
 */
import { askAgent, createSupervisorAgent } from "../src/index.js";

if (!process.env.LLM_API_KEY) {
  console.error("LLM_API_KEY manquante : ajoute-la dans apps/mastra/.env (voir LISEZMOI.md).");
  process.exit(1);
}

const question = process.argv.slice(2).join(" ") || "Quel est le prix actuel du gazole à la station 83000011 ?";
console.log(`QUESTION : ${question}\n`);

const answer = await askAgent(createSupervisorAgent(), question);

console.log(`RÉPONSE :\n${answer.text}\n`);
console.log("OUTILS APPELÉS :");
for (const call of answer.toolCalls) {
  console.log(`- ${call.tool} (${call.status}, ${call.durationMs ?? "?"} ms)${call.error ? ` : ${call.error}` : ""}`);
}
if (answer.budgetReached) console.log("Limite d'appels d'outils atteinte.");
console.log(`\nJetons : ${answer.usage.inputTokens} en entrée, ${answer.usage.outputTokens} en sortie`);
console.log(`Coût estimé : ${answer.costEur} € — durée : ${(answer.durationMs / 1000).toFixed(1)} s`);
