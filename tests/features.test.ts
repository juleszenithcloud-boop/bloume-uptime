import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { db, monitors, maintenances } from "@/db";
import { recordResult } from "@/lib/monitor-engine";
import { generateSecret, totp, verifyTotp, base32Decode, base32Encode } from "@/lib/totp";
import { inMaintenance, windowActive, windowCovers } from "@/lib/maintenance";
import { slaRows, toCsv, monthRange } from "@/lib/reports";
import { getStatusPageData } from "@/lib/stats";
import { savePage } from "@/lib/pages";

const get = async (id: string) => (await db.select().from(monitors).where(eq(monitors.id, id)))[0];
const mk = async (v: Partial<typeof monitors.$inferInsert> = {}) => (await db.insert(monitors).values({ name: "m", type: "http", target: "http://x", status: "up", ...v }).returning())[0];

describe("alerting", () => {
  it("failure threshold keeps the monitor up until N consecutive failures", async () => {
    let m = await mk({ failThreshold: 3 });
    for (let i = 0; i < 2; i++) { recordResult(m, { up: false, latency: null, error: "x" }); m = await get(m.id); expect(m.status).toBe("up"); }
    recordResult(m, { up: false, latency: null, error: "x" }); m = await get(m.id);
    expect(m.status).toBe("down");
    recordResult(m, { up: true, latency: 5 }); m = await get(m.id);
    expect(m.status).toBe("up"); expect(m.failCount).toBe(0);
  });
  it("slow responses become degraded, and count as up for uptime", async () => {
    let m = await mk({ slowMs: 100 });
    recordResult(m, { up: true, latency: 500 }); m = await get(m.id);
    expect(m.status).toBe("degraded");
    recordResult(m, { up: true, latency: 20 }); m = await get(m.id);
    expect(m.status).toBe("up");
  });
});

describe("totp", () => {
  it("matches RFC 6238 test vector (SHA1, 8 digits)", () => {
    const secret = base32Encode(Buffer.from("12345678901234567890"));
    expect(totp(secret, 59000, 30, 8)).toBe("94287082");
    expect(base32Decode(secret).toString()).toBe("12345678901234567890");
  });
  it("verifies current code and rejects wrong ones", () => {
    const s = generateSecret();
    expect(verifyTotp(s, totp(s))).toBe(true);
    expect(verifyTotp(s, "000000") && verifyTotp(s, "000001")).toBe(false);
    expect(verifyTotp(s, "abc")).toBe(false);
  });
});

describe("maintenance windows & reports", () => {
  it("window covers listed monitors, or all when empty", async () => {
    const m = await mk();
    const now = Date.now();
    const [all] = await db.insert(maintenances).values({ title: "all", startsAt: now - 1000, endsAt: now + 60000, monitorIds: "[]" }).returning();
    const [some] = await db.insert(maintenances).values({ title: "some", startsAt: now - 1000, endsAt: now + 60000, monitorIds: JSON.stringify(["other"]) }).returning();
    expect(windowActive(all, now)).toBe(true);
    expect(windowCovers(some, m.id)).toBe(false);
    expect(inMaintenance(m, [some], now)).toBe(false);
    expect(inMaintenance(m, [all], now)).toBe(true);
    expect(inMaintenance({ id: m.id, maintenanceUntil: now + 5000 }, [], now)).toBe(true);
    await db.delete(maintenances);
  });
  it("status page shows maintenance state and upcoming windows", async () => {
    const m = await mk({ name: "mw" });
    await savePage(null, { title: "Maint", slug: "maint", groups: [{ name: "g", monitorIds: [m.id] }] });
    await db.insert(maintenances).values({ title: "Upgrade", startsAt: Date.now() - 1000, endsAt: Date.now() + 60000, monitorIds: "[]" });
    const d = await getStatusPageData("maint");
    expect(d?.overall).toBe("maintenance");
    expect(d?.maintenances[0].active).toBe(true);
    await db.delete(maintenances);
  });
  it("SLA csv is escaped against formula injection", async () => {
    await mk({ name: '=HYPERLINK("x")' });
    const r = monthRange(new Date().toISOString().slice(0, 7));
    const csv = toCsv(await slaRows(r.from, r.to));
    expect(csv.split("\n")[0]).toContain("uptime_percent");
    expect(csv).toContain("'=HYPERLINK");
    expect(() => monthRange("2026-13x")).toThrow();
  });
});

import { subscribers } from "@/db";
import { GET as confirmRoute } from "@/app/api/public/confirm/route";
describe("subscriptions (double opt-in)", () => {
  it("stays unconfirmed until the token link is opened", async () => {
    const p = await savePage(null, { title: "Subs", slug: "subs" });
    await db.insert(subscribers).values({ email: "a@b.co", pageId: p!.id, token: "tok123" });
    expect((await db.select().from(subscribers).where(eq(subscribers.token, "tok123")))[0].confirmed).toBe(false);
    await confirmRoute(new Request("http://x/api/public/confirm?token=tok123"));
    expect((await db.select().from(subscribers).where(eq(subscribers.token, "tok123")))[0].confirmed).toBe(true);
  });
});

import { jsonAssert, jsonGet } from "@/lib/checks";
import { kumaToMonitors } from "@/lib/portability";
import { parseMonitorInput } from "@/lib/monitor-input";
describe("v1.3 checks & import", () => {
  it("JSON assertions read dotted/indexed paths", () => {
    const body = JSON.stringify({ status: "ok", data: { items: [{ state: "ready" }], n: 3 } });
    expect(jsonGet(JSON.parse(body), "data.items[0].state")).toBe("ready");
    expect(jsonAssert(body, "status", "ok")).toBe(true);
    expect(jsonAssert(body, "data.n", "3")).toBe(true);
    expect(jsonAssert(body, "data.n", "4")).toBe(false);
    expect(jsonAssert(body, "data.missing", "")).toBe(false);
    expect(jsonAssert(body, "data.items", "")).toBe(true);
    expect(jsonAssert("not json", "a", "")).toBe(false);
  });
  it("converts an Uptime Kuma backup", () => {
    const out = kumaToMonitors([
      { id: 1, name: "Site", type: "http", url: "https://a.io", interval: 60, maxretries: 2, accepted_statuscodes: ["200-299"], ignoreTls: true },
      { id: 2, name: "Game", type: "port", hostname: "play.a.io", port: 25565, interval: 30 },
      { id: 3, name: "KW", type: "keyword", url: "https://b.io", keyword: "hello" },
      { id: 4, name: "Unsupported", type: "docker" },
    ]);
    expect(out).toHaveLength(3);
    expect(out[0]).toMatchObject({ type: "http", insecure: true, retries: 2 });
    expect(out[1]).toMatchObject({ type: "tcp", port: 25565 });
    expect(out[2]).toMatchObject({ keyword: "hello" });
    expect(() => parseMonitorInput(out[1])).not.toThrow();
  });
  it("accepts DNS monitors and normalises tags", () => {
    const v = parseMonitorInput({ name: "d", type: "dns", target: "example.com", method: "mx", tags: " Prod, EU ,, db " });
    expect(v).toMatchObject({ type: "dns", method: "MX", tags: "prod,eu,db" });
  });
});
