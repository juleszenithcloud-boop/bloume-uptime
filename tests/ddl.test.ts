import { describe, it, expect } from "vitest";
import { pgStatements } from "@/db/pg-ddl";

describe("postgres schema", () => {
  it("creates referenced tables before the tables that point to them, whatever the export order", () => {
    const created: string[] = [];
    for (const s of pgStatements()) {
      const name = s.match(/^CREATE TABLE IF NOT EXISTS "(\w+)"/)?.[1];
      if (!name) continue;
      for (const [, parent] of s.matchAll(/REFERENCES "(\w+)"/g)) expect(created, `${name} references ${parent}`).toContain(parent);
      created.push(name);
    }
    expect(created.length).toBeGreaterThan(20);
    expect(created.indexOf("monitors")).toBeLessThan(created.indexOf("alerts"));
  });
});
