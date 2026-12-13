import { describe, it, expect } from "vitest";
import { db, checks, events, monitors } from "@/db";
import { errorBudget, heatmap, outages, reliability, trend } from "@/lib/analytics";
import { analytics, hourlyChecks, period, setObjective, objectives } from "@/lib/analytics-data";
import { flushSettings } from "@/lib/settings";

const H = 3600000;

describe("analytics maths", () => {
  it("builds outages, including one still open and one begun earlier", () => {
    const list = outages([{ ts: 0, status: "down" }, { ts: 2 * H, status: "down" }, { ts: 3 * H, status: "up" }, { ts: 8 * H, status: "down" }], H, 10 * H);
    expect(list).toEqual([{ start: H, end: 3 * H, open: false }, { start: 8 * H, end: 10 * H, open: true }]);
    expect(reliability(list, H, 10 * H)).toEqual({ count: 2, mttr: 2 * H, mtbf: 2.5 * H });
  });
  it("spends the error budget", () => {
    expect([errorBudget(1000, 0, 99), errorBudget(1000, 5, 99), errorBudget(1000, 20, 99), errorBudget(0, 0, 99), errorBudget(10, 1, 100)]).toEqual([100, 50, -100, null, -100]);
  });
  it("gives the latency trend and the weekday grid", () => {
    expect(trend([100, 100, null, 150, 150])).toBe(50);
    // 2026-01-05 is a Monday; offset -60 means UTC+1
    const grid = heatmap([{ hour: Date.parse("2026-01-05T23:00:00Z") / H, total: 4, failed: 1 }], -60);
    expect(grid[1][0]).toEqual({ total: 4, failed: 1 });
  });
  it("keeps the period sane", () => {
    const now = Date.parse("2026-03-10T12:00:00Z");
    expect(period(null, null, now)).toMatchObject({ from: "2026-02-09", to: "2026-03-10" });
    expect(period("2026-03-20", "2026-04-01", now)).toMatchObject({ from: "2026-03-10", to: "2026-03-10" });
  });
});

describe("analytics data", () => {
  it("aggregates checks by hour and applies the objective", async () => {
    const now = Date.now();
    const [m] = await db.insert(monitors).values({ name: "a", type: "http", target: "http://x", createdAt: now - 10 * H }).returning();
    await db.insert(checks).values([{ monitorId: m.id, ts: now - 1000, up: true, latency: 1 }, { monitorId: m.id, ts: now - 900, up: false, latency: null }]);
    await db.insert(events).values({ monitorId: m.id, ts: now - 2 * H, status: "down" });
    const p = period(null, null);
    const hours = await hourlyChecks(p, m.id);
    expect([hours.reduce((a, h) => a + h.total, 0), hours.reduce((a, h) => a + h.failed, 0)]).toEqual([2, 1]);
    setObjective(m.id, "95");
    await flushSettings();
    const row = (await analytics(period(null, null))).rows.find((r) => r.id === m.id)!;
    expect([row.slo, row.count]).toEqual([95, 1]);
    setObjective(m.id, "");
    expect(objectives().monitors[m.id]).toBeUndefined();
  });
});
