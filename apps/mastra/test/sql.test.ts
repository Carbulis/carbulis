import { describe, expect, it } from "vitest";
import { guardReadOnlySql, SqlGuardError } from "../src/lib/sql-guard.js";
import { runReadOnlySql } from "../src/tools/run-read-only-sql.js";
import { fakeDb } from "./helpers.js";

describe("guardReadOnlySql", () => {
  it("wraps a SELECT with a row limit", () => {
    const sql = guardReadOnlySql("SELECT * FROM v_dernier_prix;", 20);
    expect(sql).toContain("SELECT * FROM v_dernier_prix");
    expect(sql).toMatch(/LIMIT 20$/);
  });

  it("accepts WITH queries", () => {
    expect(() => guardReadOnlySql("WITH x AS (SELECT 1) SELECT * FROM x")).not.toThrow();
  });

  it("caps the limit at 200 rows", () => {
    expect(guardReadOnlySql("SELECT 1", 10_000)).toMatch(/LIMIT 200$/);
  });

  it.each([
    "DELETE FROM station",
    "UPDATE station SET adresse = 'x'",
    "SELECT 1; DROP TABLE station",
    "WITH d AS (DELETE FROM station RETURNING *) SELECT * FROM d",
    "SELECT * INTO copie FROM station",
    "SELECT pg_sleep(10)",
    "SELECT set_config('statement_timeout', '0', false)",
    "",
  ])("rejects %j", (sql) => {
    expect(() => guardReadOnlySql(sql)).toThrow(SqlGuardError);
  });

  it("ignores forbidden words inside strings and comments", () => {
    expect(() => guardReadOnlySql("SELECT 'delete; drop' AS txt -- update\nFROM station")).not.toThrow();
  });
});

describe("runReadOnlySql", () => {
  it("returns rows from the read-only db", async () => {
    const { db, calls } = fakeDb([{ n: 1 }, { n: 2 }]);
    const out = await runReadOnlySql({ sql: "SELECT n FROM t", maxRows: 2 }, db);
    expect(out).toMatchObject({ ok: true, rowCount: 2, truncated: true });
    expect(calls[0]?.sql).toMatch(/LIMIT 2$/);
  });

  it("refuses a write without calling the db", async () => {
    const { db, calls } = fakeDb([]);
    const out = await runReadOnlySql({ sql: "TRUNCATE station", maxRows: 10 }, db);
    expect(out.ok).toBe(false);
    expect(out.error).toContain("SELECT");
    expect(calls).toHaveLength(0);
  });

  it("reports PostgreSQL errors instead of throwing", async () => {
    const { db } = fakeDb(new Error("permission denied for table station"));
    const out = await runReadOnlySql({ sql: "SELECT 1", maxRows: 10 }, db);
    expect(out).toMatchObject({ ok: false });
    expect(out.error).toContain("permission denied");
  });
});
