import { describe, it, expect } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, isPg, maintenances } from "@/db";
import { pgStatements } from "@/db/pg-ddl";
import { nextOccurrence, occurrences, tooLong } from "@/lib/recurrence";
import { announceMaintenances, inMaintenance } from "@/lib/maintenance";
import { toMarkdown } from "@/lib/incident-tools";

const H = 3600000, DAY = 24 * H;
const at = (s: string) => Date.parse(s);

describe("recurring maintenance", () => {
  const w = { startsAt: at("2026-01-05T02:00:00Z"), endsAt: at("2026-01-05T03:00:00Z"), recurrence: "weekly" };
  it("repeats and is active only inside each window", () => {
    const win = { ...w, id: "x", title: "t", monitorIds: "[]", announceHours: 0, announced: null, createdAt: 0 };
    expect(inMaintenance({ id: "m", maintenanceUntil: null }, [win], at("2026-03-02T02:30:00Z"))).toBe(true);
    expect(inMaintenance({ id: "m", maintenanceUntil: null }, [win], at("2026-03-02T03:00:00Z"))).toBe(false);
    expect(inMaintenance({ id: "m", maintenanceUntil: null }, [win], at("2025-12-29T02:30:00Z"))).toBe(false);
  });
  it("skips months that lack the day", () => {
    const m = { startsAt: at("2026-01-31T10:00:00Z"), endsAt: at("2026-01-31T11:00:00Z"), recurrence: "monthly" };
    expect(occurrences(m, m.startsAt, at("2026-06-01T00:00:00Z")).map((o) => new Date(o.startsAt).getUTCMonth())).toEqual([0, 2, 4]);
  });
  it("gives the next occurrence, none once a one-off is over", () => {
    expect(nextOccurrence(w, at("2026-01-06T00:00:00Z"))?.startsAt).toBe(at("2026-01-12T02:00:00Z"));
    expect(nextOccurrence({ ...w, recurrence: "" }, at("2026-01-06T00:00:00Z"))).toBeNull();
    expect(tooLong("daily", DAY)).toBe(true);
    expect(tooLong("", 40 * DAY)).toBe(false);
  });
  it("announces each occurrence once", async () => {
    const now = Date.now();
    await db.insert(maintenances).values({ title: "up", startsAt: now + 2 * H, endsAt: now + 3 * H, recurrence: "daily", announceHours: 24 });
    const load = async () => await db.select().from(maintenances).where(eq(maintenances.title, "up"));
    expect(await announceMaintenances(await load(), now)).toBe(1);
    expect(await announceMaintenances(await load(), now + 60000)).toBe(0);
    expect(await announceMaintenances(await load(), now + DAY)).toBe(1);
  });
});

describe("incidents", () => {
  it("exports updates oldest first with the post-mortem", () => {
    const md = toMarkdown({ title: "API", impact: "major", status: "resolved", createdAt: 0, resolvedAt: H, postmortem: "Disk full",
      updates: [{ status: "resolved", message: "second", createdAt: H }, { status: "investigating", message: "first", createdAt: 0 }] }, ["web"]);
    expect(md.indexOf("first")).toBeLessThan(md.indexOf("second"));
    expect(md).toContain("## Post-mortem");
    expect(md).toContain("Affected: web");
  });
});

describe.runIf(isPg)("postgres upgrade", () => {
  it("adds new columns to tables created by an older version", async () => {
    const exec = (q: string) => (db as unknown as { execute(q: unknown): Promise<unknown> }).execute(sql.raw(q));
    await exec("ALTER TABLE maintenances DROP COLUMN recurrence");
    for (const s of pgStatements()) await exec(s);
    await db.insert(maintenances).values({ title: "after", startsAt: 1, endsAt: 2 });
    expect((await db.select().from(maintenances).where(eq(maintenances.title, "after")))[0].recurrence).toBe("");
  });
});
