import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";

type Step =
  | { tool: string; input: Record<string, unknown> }
  | { text: string };

const usage = { inputTokens: 100, outputTokens: 20, totalTokens: 120 };

function streamOf(step: Step, index: number) {
  const parts: Record<string, unknown>[] = [{ type: "stream-start", warnings: [] }];
  if ("tool" in step) {
    parts.push({ type: "tool-call", toolCallId: `call-${index}`, toolName: step.tool, input: JSON.stringify(step.input) });
    parts.push({ type: "finish", finishReason: "tool-calls", usage });
  } else {
    parts.push({ type: "text-start", id: `t-${index}` });
    parts.push({ type: "text-delta", id: `t-${index}`, delta: step.text });
    parts.push({ type: "text-end", id: `t-${index}` });
    parts.push({ type: "finish", finishReason: "stop", usage });
  }
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
}

/**
 * Fake language model that plays a fixed script: each model call returns the next
 * step (a tool call or a final text). Records the tool names offered at each call.
 */
export function scriptedModel(steps: Step[]) {
  let call = 0;
  const offeredTools: string[][] = [];
  const next = (options: { tools?: { name: string }[] }) => {
    offeredTools.push((options.tools ?? []).map((t) => t.name));
    const index = call;
    const step = steps[Math.min(index, steps.length - 1)]!;
    call += 1;
    return { step, index };
  };
  const model = new MastraLanguageModelV2Mock({
    doStream: async (options) => {
      const { step, index } = next(options);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- stream parts follow LanguageModelV2StreamPart
      return { stream: streamOf(step, index) as any };
    },
    doGenerate: async (options) => {
      const { step, index } = next(options);
      const content =
        "tool" in step
          ? [{ type: "tool-call" as const, toolCallId: `call-${index}`, toolName: step.tool, input: JSON.stringify(step.input) }]
          : [{ type: "text" as const, text: step.text }];
      return { content, finishReason: "tool" in step ? "tool-calls" : "stop", usage, warnings: [] };
    },
  });
  return { model, offeredTools, calls: () => call };
}
