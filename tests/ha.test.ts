import { describe, it, expect } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, dbKind, isPg, transact, sqlRows, monitors, dailyStats, leaderLease, settings } from "@/db";
import { acquireLeadership, amLeader, INSTANCE_ID } from "@/lib/leader";
import { recordResult } from "@/lib/monitor-engine";
import { getSetting, setSetting, loadSettings, flushSettings } from "@/lib/settings";
import { dayKey } from "@/lib/utils";

describe(`database layer (${dbKind})`, () => {
  it("runs on the driver selected by DATABASE_URL", () => {
    expect(dbKind).toBe(/^(postgres|pglite):/i.test(process.env.DATABASE_URL ?? "") ? "pg" : "sqlite");
  });

  it("upserts daily statistics atomically", async () => {
    const [m] = await db.insert(monitors).values({ name: "ha", type: "http", target: "http://x", status: "up" }).returning();
    await recordResult(m, { up: true, latency: 10 });
    await recordResult({ ...m, status: "up" }, { up: false, latency: null, error: "x" });
    await recordResult({ ...m, status: "up" }, { up: true, latency: 30 });
    const [row] = await db.select().from(dailyStats).where(eq(dailyStats.monitorId, m.id));
    expect(row.day).toBe(dayKey(Date.now()));
    expect([row.total, row.up, row.latSum]).toEqual([3, 2, 40]);
  });

  it("rolls a transaction back on error", async () => {
    await expect(transact(async (d) => { await d.insert(settings).values({ key: "tx-test", value: "1" }); throw new Error("boom"); })).rejects.toThrow("boom");
    expect(await db.select().from(settings).where(eq(settings.key, "tx-test"))).toEqual([]);
    await transact(async (d) => { await d.insert(settings).values({ key: "tx-test", value: "2" }); });
    expect((await db.select().from(settings).where(eq(settings.key, "tx-test")))[0].value).toBe("2");
  });

  it("runs raw SQL through the dialect-independent helper", async () => {
    const rows = await sqlRows<{ n: number | string }>(sql`SELECT 1 AS n`);
    expect(Number(rows[0].n)).toBe(1);
  });

  it("keeps settings in a write-through cache and reloads them from the database", async () => {
    setSetting("brandName", "Acme");
    expect(getSetting("brandName")).toBe("Acme");
    await flushSettings();
    await db.update(settings).set({ value: "Other" }).where(eq(settings.key, "brandName")); // another instance changed it
    expect(getSetting("brandName")).toBe("Acme");
    await loadSettings();
    expect(getSetting("brandName")).toBe("Other");
  });

  it("elects a single leader through the lease", async () => {
    const now = Date.now();
    expect(await acquireLeadership(now)).toBe(true);
    expect(amLeader()).toBe(true);
    if (!isPg) return; // SQLite is single-instance: always leader, no lease row
    expect((await db.select().from(leaderLease))[0].holder).toBe(INSTANCE_ID);
    expect(await acquireLeadership(now + 5000)).toBe(true); // renewal
    await db.update(leaderLease).set({ holder: "other-instance", expiresAt: now + 60000 }).where(eq(leaderLease.id, "engine"));
    expect(await acquireLeadership(now + 10000)).toBe(false); // another instance holds a valid lease
    expect(amLeader()).toBe(false);
    expect(await acquireLeadership(now + 61000)).toBe(true); // lease expired: takeover
    expect((await db.select().from(leaderLease))[0].holder).toBe(INSTANCE_ID);
  });
});
