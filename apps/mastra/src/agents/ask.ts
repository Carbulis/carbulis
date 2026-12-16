import type { Agent } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";
import { costInEuros, ToolCallTracer, TRACER_KEY, type ToolCallTrace, type TokenUsage } from "../lib/guardrails.js";
import { pricingFromEnv } from "../lib/model.js";

export interface AgentAnswer {
  text: string;
  toolCalls: ToolCallTrace[];
  budgetReached: boolean;
  usage: { inputTokens: number; outputTokens: number };
  costEur: number;
  durationMs: number;
}

/**
 * Asks one question to an agent (normally the supervisor) and returns the answer
 * with its full trace: every tool call, tokens used and cost. This is what the
 * discussion space of the platform will call.
 */
export async function askAgent(
  agent: Agent,
  question: string,
  options: { pricing?: { inputEurPerMTok: number; outputEurPerMTok: number }; maxToolCalls?: number } = {},
): Promise<AgentAnswer> {
  const tracer = new ToolCallTracer(options.maxToolCalls);
  const requestContext = new RequestContext();
  requestContext.set(TRACER_KEY, tracer);
  const started = Date.now();

  const result = await agent.generate(question, { requestContext });

  const usage = ((result as { totalUsage?: TokenUsage }).totalUsage ?? (result as { usage?: TokenUsage }).usage ?? {}) as TokenUsage;
  const inputTokens = usage.inputTokens ?? 0;
  const outputTokens = usage.outputTokens ?? 0;
  return {
    text: result.text,
    toolCalls: tracer.calls,
    budgetReached: tracer.blocked,
    usage: { inputTokens, outputTokens },
    costEur: costInEuros({ inputTokens, outputTokens }, options.pricing ?? pricingFromEnv()),
    durationMs: Date.now() - started,
  };
}
