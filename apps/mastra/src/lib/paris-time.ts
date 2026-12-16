/**
 * The database stores TIMESTAMP WITHOUT TIME ZONE values in Paris wall-clock time
 * (collector, normalize.py: "naive, Paris time"). They must be read as Paris time
 * whatever the server's time zone (the Coolify container runs in UTC).
 */

const NAIVE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;

/** Offset of Paris from UTC, in minutes, at a given instant (60 in winter, 120 in summer). */
function parisOffsetMinutes(instant: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return Math.round((asUtc - instant.getTime()) / 60000);
}

/** Converts a date from the database or an API to an instant; naive strings are Paris time. */
export function toInstant(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const m = NAIVE.exec(value.trim());
  if (!m) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const [, y, mo, d, h = "0", mi = "0", s = "0"] = m;
  const wallAsUtc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
  // Two passes handle the days when Paris changes between winter and summer time.
  let instant = wallAsUtc - parisOffsetMinutes(new Date(wallAsUtc)) * 60000;
  instant = wallAsUtc - parisOffsetMinutes(new Date(instant)) * 60000;
  return new Date(instant);
}

/** Paris wall-clock ISO string with its offset, e.g. 2025-10-08T00:00:00+02:00, so agents read local dates. */
export function toParisIso(instant: Date): string {
  const offset = parisOffsetMinutes(instant);
  const local = new Date(instant.getTime() + offset * 60000).toISOString().slice(0, 19);
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset);
  return `${local}${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

export function toIso(value: Date | string | null | undefined): string | null {
  const instant = toInstant(value);
  return instant ? toParisIso(instant) : null;
}
