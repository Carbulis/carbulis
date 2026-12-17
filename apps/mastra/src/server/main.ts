import { serve } from "@hono/node-server";
import { createCarbulisMastra } from "../index.js";
import { createTopicGuard } from "../lib/topic-guard.js";
import { createServer } from "./app.js";

/** Entry point of the Mastra container. Configuration comes from Coolify environment variables. */
const token = process.env.MASTRA_INTERNAL_TOKEN;
if (!token) {
  console.error("MASTRA_INTERNAL_TOKEN manquant : le serveur refuse de démarrer sans jeton d'accès.");
  process.exit(1);
}
if (!process.env.LLM_API_KEY) console.warn("LLM_API_KEY absente : les agents ne pourront pas répondre.");
if (!process.env.MASTRA_DATABASE_URL_LECTURE) console.warn("MASTRA_DATABASE_URL_LECTURE absente : les outils de base répondront « non configuré ».");

const port = Number(process.env.PORT ?? 4111);
const app = createServer({ mastra: createCarbulisMastra(), token, guard: createTopicGuard() });

serve({ fetch: app.fetch, port }, () => {
  console.log(`Serveur Mastra Carbulis prêt sur le port ${port}.`);
});
