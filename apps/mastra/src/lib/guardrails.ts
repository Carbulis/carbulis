import type { ToolHooks } from "@mastra/core/tools";

/** Maximum reasoning steps per agent call (each tool round-trip is one step). */
export const MAX_STEPS = { supervisor: 6, specialist: 8 } as const;

/** Maximum tool calls for one user question, all agents included. */
export const MAX_TOOL_CALLS_PER_QUESTION = 15;

/** After this many failures of the same tool in one question, further calls to it are blocked. */
export const MAX_FAILURES_PER_TOOL = 2;

/** Errors that a retry cannot fix (missing configuration, access refused): blocked after the first one. */
const PERMANENT_ERROR = /non configur|absente|permission denied|not configured/i;

export interface ToolCallTrace {
  order: number;
  tool: string;
  input: unknown;
  startedAt: string;
  durationMs: number | null;
  status: "ok" | "error" | "blocked";
  error?: string;
  outputPreview?: string;
}

const preview = (value: unknown, max = 300): string => {
  let text: string;
  try {
    text = typeof value === "string" ? value : JSON.stringify(value);
  } catch {
    text = String(value);
  }
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

/**
 * Records every tool call of one question (traceability) and blocks calls beyond
 * the budget. One tracer per question: create it, pass `hooks` to the agent call,
 * then read `calls`.
 */
export class ToolCallTracer {
  readonly calls: ToolCallTrace[] = [];
  private readonly started = new Map<number, number>();

  constructor(
    private readonly maxCalls: number = MAX_TOOL_CALLS_PER_QUESTION,
    private readonly now: () => number = Date.now,
  ) {}

  get hooks(): ToolHooks {
    return {
      beforeToolCall: ({ toolName, input }) => {
        const order = this.calls.length + 1;
        const startedAt = this.now();
        const failures = this.calls.filter((c) => c.tool === toolName && c.status === "error");
        const permanent = failures.some((c) => PERMANENT_ERROR.test(c.error ?? ""));
        if (permanent || failures.length >= MAX_FAILURES_PER_TOOL) {
          const reason = failures.at(-1)?.error ?? "erreur";
          this.calls.push({ order, tool: toolName, input, startedAt: new Date(startedAt).toISOString(), durationMs: 0, status: "blocked", error: `Outil déjà en échec : ${reason}` });
          return {
            proceed: false,
            output: { error: `L'outil ${toolName} est indisponible pour cette question (${reason}). Ne le rappelle pas : réponds sans cette donnée et signale qu'elle manque.` },
          };
        }
        if (order > this.maxCalls) {
          this.calls.push({ order, tool: toolName, input, startedAt: new Date(startedAt).toISOString(), durationMs: 0, status: "blocked", error: "Budget d'appels d'outils dépassé." });
          return {
            proceed: false,
            output: { error: `Limite de ${this.maxCalls} appels d'outils atteinte pour cette question : répondre avec les informations déjà obtenues.` },
          };
        }
        this.calls.push({ order, tool: toolName, input, startedAt: new Date(startedAt).toISOString(), durationMs: null, status: "ok" });
        this.started.set(order, startedAt);
        return undefined;
      },
      afterToolCall: ({ toolName, output, error }) => {
        const entry = [...this.calls].reverse().find((c) => c.tool === toolName && c.durationMs === null);
        if (!entry) return;
        entry.durationMs = this.now() - (this.started.get(entry.order) ?? this.now());
        if (error) {
          entry.status = "error";
          entry.error = error instanceof Error ? error.message : preview(error);
        } else {
          entry.outputPreview = preview(output);
        }
      },
    };
  }

  /** Tokens of every model call of the question, sub-agents included (filled by agentDefaults). */
  readonly usage = { inputTokens: 0, outputTokens: 0, modelRuns: 0 };

  addUsage(u: TokenUsage | undefined) {
    this.usage.inputTokens += u?.inputTokens ?? 0;
    this.usage.outputTokens += u?.outputTokens ?? 0;
    this.usage.modelRuns += 1;
  }

  get blocked(): boolean {
    return this.calls.some((c) => c.status === "blocked");
  }
}

/** Key under which the tracer of the current question is stored in the request context. */
export const TRACER_KEY = "carbulis.tracer";

type ContextWithRequest = { requestContext?: { get(key: string): unknown } };

function tracerFrom(context: unknown): ToolCallTracer | undefined {
  const value = (context as ContextWithRequest | undefined)?.requestContext?.get(TRACER_KEY);
  return value instanceof ToolCallTracer ? value : undefined;
}

/**
 * Static hooks given to every agent: they forward to the tracer of the current
 * question, found in the request context (shared by the supervisor and its sub-agents).
 */
export const tracingHooks: ToolHooks = {
  beforeToolCall: (ctx) => tracerFrom(ctx.context)?.hooks.beforeToolCall?.(ctx),
  afterToolCall: (ctx) => tracerFrom(ctx.context)?.hooks.afterToolCall?.(ctx),
};

/**
 * Default options of every agent, resolved per call: the step limit, and an onFinish
 * that adds the tokens of THIS agent run to the tracer of the question. Without it,
 * the tokens of sub-agents called by the supervisor would not be counted.
 */
export function agentDefaults(maxSteps: number) {
  return ({ requestContext }: { requestContext?: { get(key: string): unknown } }) => {
    const tracer = requestContext?.get(TRACER_KEY);
    return {
      maxSteps,
      onFinish: (result: { totalUsage?: TokenUsage; usage?: TokenUsage }) => {
        if (tracer instanceof ToolCallTracer) tracer.addUsage(result.totalUsage ?? result.usage);
      },
    };
  };
}

export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
}

export function costInEuros(usage: TokenUsage, pricing: { inputEurPerMTok: number; outputEurPerMTok: number }): number {
  const input = usage.inputTokens ?? 0;
  const output = usage.outputTokens ?? 0;
  const cost = (input * pricing.inputEurPerMTok + output * pricing.outputEurPerMTok) / 1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
