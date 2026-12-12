import { describe, it, expect, afterAll } from "vitest";
import net from "node:net";
import http from "node:http";
import { eq } from "drizzle-orm";
import { db, monitors, checks } from "@/db";
import { tcpCheck, httpCheck, runCheck } from "@/lib/checks";
import { recordResult, checkMonitor } from "@/lib/monitor-engine";
import { uptimeFor, dailyBars } from "@/lib/stats";
import { savePage } from "@/lib/pages";
import { getStatusPageData } from "@/lib/stats";

const srv = http.createServer((req, res) => { res.statusCode = req.url === "/bad" ? 500 : 200; res.end("hello bloume"); });
const tcp = net.createServer((s) => s.end());
await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
await new Promise<void>((r) => tcp.listen(0, "127.0.0.1", r));
const hp = (srv.address() as net.AddressInfo).port, tp = (tcp.address() as net.AddressInfo).port;
afterAll(() => { srv.close(); tcp.close(); });

const base = { method: "GET", headers: "{}", body: "", expectedStatus: "200-299", keyword: "", timeoutMs: 3000, port: null };

describe("checks", () => {
  it("tcp up/down", async () => {
    expect((await tcpCheck("127.0.0.1", tp, 2000)).up).toBe(true);
    expect((await tcpCheck("127.0.0.1", 1, 2000)).up).toBe(false);
  });
  it("http status + keyword", async () => {
    expect((await httpCheck({ ...base, type: "http", target: `http://127.0.0.1:${hp}/` })).up).toBe(true);
    expect((await httpCheck({ ...base, type: "http", target: `http://127.0.0.1:${hp}/bad` })).up).toBe(false);
    expect((await httpCheck({ ...base, type: "http", target: `http://127.0.0.1:${hp}/`, keyword: "bloume" })).up).toBe(true);
    expect((await httpCheck({ ...base, type: "http", target: `http://127.0.0.1:${hp}/`, keyword: "nope" })).up).toBe(false);
  });
  it("ping localhost works (ICMP or TCP fallback)", async () => {
    expect((await runCheck({ ...base, type: "ping", target: "127.0.0.1", port: tp })).up).toBe(true);
  });
});

describe("engine persistence", () => {
  it("records results, aggregates and transitions", async () => {
    const [m] = await db.insert(monitors).values({ name: "t", type: "http", target: `http://127.0.0.1:${hp}/`, retries: 0 }).returning();
    await checkMonitor(m);
    let [cur] = await db.select().from(monitors).where(eq(monitors.id, m.id));
    expect(cur.status).toBe("up");
    await recordResult(cur, { up: false, latency: null, error: "boom" });
    [cur] = await db.select().from(monitors).where(eq(monitors.id, m.id));
    expect(cur.status).toBe("down");
    expect(await db.select().from(checks).where(eq(checks.monitorId, m.id))).toHaveLength(2);
    expect(await uptimeFor(m.id, 1)).toBe(50);
    expect((await dailyBars([m.id], 90))[m.id]).toHaveLength(90);
  });
  it("status page data", async () => {
    const [m] = await db.select().from(monitors);
    await savePage(null, { title: "Demo", slug: "demo", isHome: true, groups: [{ name: "Core", monitorIds: [m.id] }] });
    const d = await getStatusPageData("demo");
    expect(d?.groups[0].monitors).toHaveLength(1);
    expect(d?.overall).toBe("outage");
    expect(await getStatusPageData("missing")).toBeNull();
    await expect(savePage(null, { title: "Dup", slug: "demo" })).rejects.toThrow(/Slug/);
  });
});

import { exportAll, importAll } from "@/lib/portability";
import { setSetting } from "@/lib/settings";
import { incidents, events } from "@/db";
import { sendToChannel } from "@/lib/notify";

describe("v1.1 features", () => {
  it("auto incident opens on down and resolves on recovery, with events logged", async () => {
    setSetting("autoIncidents", "true");
    const [m] = await db.insert(monitors).values({ name: "auto", type: "http", target: "http://x", status: "up", retries: 0 }).returning();
    await recordResult(m, { up: false, latency: null, error: "boom" });
    let inc = await db.select().from(incidents).where(eq(incidents.monitorId, m.id));
    expect(inc).toHaveLength(1);
    expect(inc[0].resolvedAt).toBeNull();
    const [down] = await db.select().from(monitors).where(eq(monitors.id, m.id));
    await recordResult(down, { up: true, latency: 5 });
    inc = await db.select().from(incidents).where(eq(incidents.monitorId, m.id));
    expect(inc[0].status).toBe("resolved");
    expect(await db.select().from(events).where(eq(events.monitorId, m.id))).toHaveLength(2);
    setSetting("autoIncidents", "false");
  });
  it("export then import round-trips monitors and pages", async () => {
    const dump = await exportAll();
    const before = dump.monitors.length;
    const r = await importAll(JSON.parse(JSON.stringify(dump)));
    expect(r.monitors).toBe(before);
    expect(r.statusPages).toBe(dump.statusPages.length);
    expect((await exportAll()).statusPages.some((p) => p.slug.startsWith("demo-"))).toBe(true);
  });
  it("unknown channel type is rejected", async () => {
    await expect(sendToChannel("nope", {}, { kind: "test", monitor: "x", message: "m", at: 1 })).rejects.toThrow(/Unknown/);
  });
});
