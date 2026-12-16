import { describe, expect, it } from "vitest";
import { toInstant, toIso } from "../src/lib/paris-time.js";

describe("toInstant (Paris wall-clock values from the database)", () => {
  it("reads naive timestamps as Paris time, winter and summer", () => {
    expect(toInstant("2026-12-16 15:27:03")?.toISOString()).toBe("2026-12-16T14:27:03.000Z"); // UTC+1
    expect(toIso("2026-12-16 15:27:03")).toBe("2026-12-16T15:27:03+01:00");
    expect(toIso("2026-07-01 12:00:00")).toBe("2026-07-01T12:00:00+02:00"); // UTC+2
    expect(toIso("2025-10-08")).toBe("2025-10-08T00:00:00+02:00"); // midnight in Paris
  });

  it("handles the night of the change to winter time", () => {
    expect(toInstant("2026-10-25 04:00:00")?.toISOString()).toBe("2026-10-25T03:00:00.000Z");
  });

  it("keeps explicit offsets and Date objects as they are", () => {
    expect(toIso("2026-12-16T00:01:00Z")).toBe("2026-12-16T01:01:00+01:00");
    const d = new Date("2026-12-16T10:00:00Z");
    expect(toInstant(d)).toBe(d);
    expect(toInstant(null)).toBeNull();
  });
});
