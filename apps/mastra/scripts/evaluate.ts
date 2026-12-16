/**
 * Runs the evaluation questions on both systems and writes a CSV for the Excel grid.
 *
 * Usage (in apps/mastra):
 *   pnpm evaluate                          # 20 questions × 2 systems
 *   pnpm evaluate --sans-base              # only questions that do not need the database
 *   pnpm evaluate --only=1,4,13            # some questions
 *   pnpm evaluate --systeme=multi          # multi | unique | les-deux
 *   pnpm evaluate --station-fermee=12345 --station-perimee=67890
 *     (station fermée : une station dont les horaires publiés indiquent « fermé » aujourd'hui, prise dans le flux en direct)
 *   pnpm evaluate --pause=5                # seconds between calls (free Mistral plan is rate limited)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { askAgent } from "../src/agents/ask.js";
import { createSingleAgent } from "../src/agents/single-agent.js";
import { createSupervisorAgent } from "../src/agents/supervisor.js";
import { runEvaluation, type SystemName, toCsv } from "../src/evaluation/run.js";

if (!process.env.LLM_API_KEY) {
  console.error("LLM_API_KEY manquante : ajoute-la dans apps/mastra/.env.");
  process.exit(1);
}

const args = new Map(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k ?? "", v ?? "true"] as const;
}));

const systemArg = args.get("systeme") ?? "les-deux";
const systems: SystemName[] = systemArg === "multi" ? ["Multi-agents"] : systemArg === "unique" ? ["Agent unique"] : ["Multi-agents", "Agent unique"];
const only = args.get("only")?.split(",").map(Number).filter(Number.isFinite);
const pauseS = Number(args.get("pause") ?? 3);

const agents = { "Multi-agents": createSupervisorAgent(), "Agent unique": createSingleAgent() } as const;

const { rows, skipped } = await runEvaluation((system, question) => askAgent(agents[system], question), {
  systems,
  only,
  withoutDatabase: args.has("sans-base"),
  ids: { stationFermee: args.get("station-fermee"), stationPerimee: args.get("station-perimee") },
  delayMs: Number.isFinite(pauseS) ? pauseS * 1000 : 3000,
  log: (line) => console.log(line),
});

mkdirSync("evaluation", { recursive: true });
const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
const file = `evaluation/resultats-${stamp}.csv`;
writeFileSync(file, toCsv(rows));
writeFileSync(file.replace(/\.csv$/, ".json"), JSON.stringify({ rows, skipped }, null, 2));

console.log(`\n${rows.length} réponses enregistrées dans ${file} (et .json).`);
const failed = rows.filter((r) => r.error);
if (failed.length) console.log(`${failed.length} appel(s) en erreur : voir la colonne « Erreur ».`);
for (const s of skipped) console.log(`Q${s.id} non lancée : ${s.reason}.`);
const cost = rows.reduce((t, r) => t + r.costEur, 0);
console.log(`Coût total estimé : ${cost.toFixed(6)} €. Reste à juger la colonne « Réponse juste » dans la grille.`);
