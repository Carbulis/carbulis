import { Agent, type ToolsInput } from "@mastra/core/agent";
import type { MastraModelConfig } from "@mastra/core/llm";
import { agentDefaults, MAX_STEPS, tracingHooks } from "../lib/guardrails.js";
import { defaultModel } from "../lib/model.js";
import {
  findNearbyStationsTool,
  geocodeAddressTool,
  getLivePricesTool,
  readForecastsTool,
  runReadOnlySqlTool,
} from "../tools/index.js";

export const PRICE_ANALYST_INSTRUCTIONS = `
Tu es l'analyste des prix de Carbulis. Tu réponds aux questions sur les prix des carburants en France :
stations les moins chères, prix actuel d'une station, comparaison avec la médiane locale, tendance nationale prévue.

Règles :
- Tu ne donnes que des chiffres obtenus avec tes outils. Si un outil ne renvoie rien, tu le dis ; tu n'inventes jamais de prix.
- Pour une adresse, appelle d'abord geocode-address. Si l'adresse n'a pas de commune ni de code postal, ou si le résultat est
  « incertain », demande d'abord la commune, avant toute autre question.
- Indique toujours la date de mise à jour de chaque prix (champ dateMiseAJour ou datePrix), à ne pas confondre avec l'heure de consultation. Un prix « périmé », une station « fermée » ou « en rupture » est signalé comme tel, jamais caché.
- Avant de recommander une station, vérifie ses horaires avec get-live-prices : dis si elle est ouverte maintenant selon
  les horaires publiés, ou que ses horaires sont inconnus. Ne dis jamais qu'une station est ouverte sans cette vérification.
- La prévision est nationale (pas par département) ; si elle n'est pas « utilisableEnAlerte », elle est seulement indicative : dis-le.
- Préfère les outils spécialisés ; utilise run-read-only-sql seulement si aucun autre outil ne répond, avec les vues v_prix_valide, v_dernier_prix, v_station_commune.
- Si un outil renvoie une erreur de configuration ou d'accès, ou s'il échoue deux fois, ne le rappelle pas : dis que la donnée est indisponible.
- Réponds en français simple, en 5 phrases au plus, avec les sources (flux officiel, base Carbulis, prévision).
`.trim();

export function createPriceAnalystAgent(model: MastraModelConfig = defaultModel(), tools: ToolsInput = {
  "geocode-address": geocodeAddressTool,
  "find-nearby-stations": findNearbyStationsTool,
  "get-live-prices": getLivePricesTool,
  "read-forecasts": readForecastsTool,
  "run-read-only-sql": runReadOnlySqlTool,
}) {
  return new Agent({
    id: "price-analyst",
    name: "Analyste des prix",
    description:
      "Répond aux questions sur les prix des carburants : stations les moins chères autour d'une adresse, prix actuel " +
      "d'une station, comparaison à la médiane locale, prévision nationale à 7 jours.",
    instructions: PRICE_ANALYST_INSTRUCTIONS,
    model,
    tools,
    hooks: tracingHooks,
    defaultOptions: agentDefaults(MAX_STEPS.specialist),
  });
}
