import type { MastraModelConfig } from "@mastra/core/llm";

/**
 * Language model used by every agent: Mistral Small (decision recorded in CLAUDE.md).
 * The key comes from LLM_API_KEY (Coolify only). MASTRA_MODEL_ID can override the
 * model id, e.g. to pin a dated version of Mistral Small 4.
 */
export const DEFAULT_MODEL_ID = "mistral/mistral-small-latest";

export function defaultModel(): MastraModelConfig {
  const id = (process.env.MASTRA_MODEL_ID ?? DEFAULT_MODEL_ID) as `${string}/${string}`;
  return { id, apiKey: process.env.LLM_API_KEY };
}

/**
 * Price per million tokens, in euros, used to follow the cost of each answer.
 * TO CONFIRM on the Mistral pricing page before the evaluation; can be overridden
 * with MASTRA_PRICE_INPUT_EUR_PER_MTOK and MASTRA_PRICE_OUTPUT_EUR_PER_MTOK.
 */
export const DEFAULT_PRICING = { inputEurPerMTok: 0.1, outputEurPerMTok: 0.3 };

export function pricingFromEnv() {
  const read = (name: string, fallback: number) => {
    const value = Number(process.env[name]);
    return Number.isFinite(value) && value >= 0 && process.env[name] !== undefined ? value : fallback;
  };
  return {
    inputEurPerMTok: read("MASTRA_PRICE_INPUT_EUR_PER_MTOK", DEFAULT_PRICING.inputEurPerMTok),
    outputEurPerMTok: read("MASTRA_PRICE_OUTPUT_EUR_PER_MTOK", DEFAULT_PRICING.outputEurPerMTok),
  };
}
