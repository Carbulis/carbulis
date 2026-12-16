import type { AgentAnswer } from "../agents/ask.js";
import { EVAL_QUESTIONS, type EvalQuestion } from "./questions.js";

export type SystemName = "Multi-agents" | "Agent unique";

export interface EvalRow {
  id: number;
  category: string;
  system: SystemName;
  date: string;
  question: string;
  answer: string;
  toolsCalled: string[];
  /** Automatic check only: expected data tools present and no forbidden tool. Correctness stays a human judgement. */
  toolsCheck: "Oui" | "Non";
  durationS: number;
  inputTokens: number;
  outputTokens: number;
  costEur: number;
  error: string | null;
}

export interface EvalOptions {
  only?: number[];
  systems?: SystemName[];
  withoutDatabase?: boolean;
  ids?: { stationFermee?: string; stationPerimee?: string };
  delayMs?: number;
  log?: (line: string) => void;
}

/** Questions to run, with placeholders replaced; questions missing their id are skipped with a reason. */
export function selectQuestions(options: EvalOptions) {
  const selected: (EvalQuestion & { finalText: string })[] = [];
  const skipped: { id: number; reason: string }[] = [];
  for (const q of EVAL_QUESTIONS) {
    if (options.only && !options.only.includes(q.id)) continue;
    if (options.withoutDatabase && q.needsDatabase) {
      skipped.push({ id: q.id, reason: "a besoin de la base" });
      continue;
    }
    let finalText = q.text;
    if (q.placeholder) {
      const value = options.ids?.[q.placeholder];
      if (!value) {
        skipped.push({ id: q.id, reason: `identifiant --${q.placeholder === "stationFermee" ? "station-fermee" : "station-perimee"} manquant` });
        continue;
      }
      finalText = q.text.replace(`{${q.placeholder}}`, value);
    }
    selected.push({ ...q, finalText });
  }
  return { selected, skipped };
}

export function checkTools(q: EvalQuestion, called: string[]): "Oui" | "Non" {
  const data = called.filter((t) => !t.startsWith("agent-"));
  if (q.forbiddenTools?.includes("*") && data.length > 0) return "Non";
  if (q.forbiddenTools?.some((t) => data.includes(t))) return "Non";
  return q.expectedTools.every((t) => data.includes(t)) ? "Oui" : "Non";
}

export async function runEvaluation(
  ask: (system: SystemName, question: string) => Promise<AgentAnswer>,
  options: EvalOptions = {},
  now: () => Date = () => new Date(),
): Promise<{ rows: EvalRow[]; skipped: { id: number; reason: string }[] }> {
  const systems = options.systems ?? ["Multi-agents", "Agent unique"];
  const { selected, skipped } = selectQuestions(options);
  const log = options.log ?? (() => undefined);
  const rows: EvalRow[] = [];

  for (const q of selected) {
    for (const system of systems) {
      log(`Q${q.id} (${system})…`);
      const date = now().toISOString().slice(0, 10);
      const base = { id: q.id, category: q.category, system, date, question: q.finalText };
      try {
        const a = await ask(system, q.finalText);
        const toolsCalled = a.toolCalls.map((c) => (c.status === "ok" ? c.tool : `${c.tool} (${c.status})`));
        rows.push({
          ...base,
          answer: a.text,
          toolsCalled,
          toolsCheck: checkTools(q, a.toolCalls.filter((c) => c.status !== "blocked").map((c) => c.tool)),
          durationS: Math.round(a.durationMs / 100) / 10,
          inputTokens: a.usage.inputTokens,
          outputTokens: a.usage.outputTokens,
          costEur: a.costEur,
          error: null,
        });
      } catch (error) {
        rows.push({ ...base, answer: "", toolsCalled: [], toolsCheck: "Non", durationS: 0, inputTokens: 0, outputTokens: 0, costEur: 0, error: error instanceof Error ? error.message : String(error) });
      }
      if (options.delayMs) await new Promise((r) => setTimeout(r, options.delayMs));
    }
  }
  return { rows, skipped };
}

const cell = (v: string | number) => {
  const s = String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * CSV for the French Excel (separator « ; », decimal comma), columns in the order of
 * the « Résultats » sheet so that they can be pasted directly.
 */
export function toCsv(rows: EvalRow[]): string {
  const header = ["N°", "Catégorie", "Système", "Date du test", "Réponse juste (à juger)", "Bons outils (contrôle auto)", "Outils appelés (dans l'ordre)", "Durée (s)", "Jetons entrée", "Jetons sortie", "Coût (€)", "Réponse de l'agent", "Erreur"];
  const dec = (n: number) => String(n).replace(".", ",");
  const lines = rows.map((r) =>
    [r.id, r.category, r.system, r.date, "", r.toolsCheck, r.toolsCalled.join(", "), dec(r.durationS), r.inputTokens, r.outputTokens, dec(r.costEur), r.answer, r.error ?? ""].map(cell).join(";"),
  );
  return "﻿" + [header.join(";"), ...lines].join("\r\n") + "\r\n";
}
