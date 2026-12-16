/** fetch signature used by tools calling public APIs; replaced by a fake in tests. */
import { toInstant } from "./paris-time.js";

export type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export const HTTP_TIMEOUT_MS = 8000;

export async function getJson(fetchFn: FetchLike, url: string): Promise<unknown> {
  const response = await fetchFn(url, { signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`Service indisponible (HTTP ${response.status}).`);
  }
  return response.json();
}

/** Fuel ids of the ministry feed, as stored in the carburant table. */
export const FUELS = ["Gazole", "SP95", "E85", "GPLc", "E10", "SP98"] as const;
export type Fuel = (typeof FUELS)[number];

/** A price older than this is reported as stale (INV-2 / US2). */
export const STALE_AFTER_HOURS = 48;

export function ageInHours(date: Date | string | null | undefined, now: Date): number | null {
  const instant = toInstant(date);
  if (!instant) return null;
  const time = instant.getTime();
  return Math.round(((now.getTime() - time) / 3_600_000) * 10) / 10;
}
