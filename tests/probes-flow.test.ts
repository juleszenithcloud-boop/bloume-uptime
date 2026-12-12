import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import net from "node:net";
import { eq } from "drizzle-orm";
import { db, monitors, probeResults } from "@/db";
import { flowCheck, parseFlow } from "@/lib/checks";
import { recordResult } from "@/lib/monitor-engine";
import { createProbe, authProbe, jobsForProbes, quorum, saveLocation, HUB } from "@/lib/probes";
import { setSetting } from "@/lib/settings";
import { GET as jobsRoute } from "@/app/api/probe/jobs/route";
import { POST as resultsRoute } from "@/app/api/probe/results/route";
import { getStatusPageData } from "@/lib/stats";
import { savePage } from "@/lib/pages";

const srv = http.createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c));
  req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.url === "/login" && req.method === "POST") return void res.end(JSON.stringify(JSON.parse(body).pass === "ok" ? { data: { token: "abc123" } } : { error: "bad" }));
    if (req.url === "/me") { if (req.headers.authorization !== "Bearer abc123") { res.statusCode = 401; return void res.end("{}"); } return void res.end(JSON.stringify({ user: { name: "demo" } })); }
    res.statusCode = 404; res.end("{}");
  });
});
await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(srv.address() as net.AddressInfo).port}`;
afterAll(() => srv.close());
const get = async (id: string) => (await db.select().from(monitors).where(eq(monitors.id, id)))[0];
const mk = async (v: Partial<typeof monitors.$inferInsert> = {}) => (await db.insert(monitors).values({ name: "m", type: "http", target: "http://x", status: "up", intervalSec: 60, ...v }).returning())[0];

describe("multi-step flows", () => {
  const flow = (pass: string, who = "demo") => JSON.stringify([
    { name: "login", method: "POST", url: `${base}/login`, headers: { "content-type": "application/json" }, body: JSON.stringify({ pass }), extract: { token: "data.token" } },
    { name: "me", url: `${base}/me`, headers: { authorization: "Bearer {{token}}" }, assert: { path: "user.name", equals: who } }]);
  it("passes when extraction feeds the next step", async () => { expect((await flowCheck(flow("ok"), 3000)).up).toBe(true); });
  it("reports which step failed and why", async () => {
    expect((await flowCheck(flow("nope"), 3000)).error).toMatch(/Step 1 "login": "data.token" not found/);
    expect((await flowCheck(flow("ok", "someone"), 3000)).error).toMatch(/Step 2 "me": assertion/);
    expect((await flowCheck(JSON.stringify([{ url: `${base}/missing` }]), 3000)).error).toMatch(/unexpected status 404/);
  });
  it("rejects invalid definitions", () => {
    expect(() => parseFlow("nope")).toThrow(); expect(() => parseFlow("[]")).toThrow(); expect(() => parseFlow('[{"url":"ftp://x"}]')).toThrow();
  });
});

describe("remote probes & quorum", () => {
  it("authenticates probes by token and never shares credentials", async () => {
    const { probe, token } = await createProbe("fra", "Frankfurt");
    expect((await authProbe(`Bearer ${token}`))?.id).toBe(probe.id);
    expect(await authProbe("Bearer bu_probe_wrong")).toBeNull();
    expect(await authProbe(null)).toBeNull();
    await mk({ name: "secret-mon", target: "http://secret-target.test", multi: true, basicAuth: "u:p", headers: '{"authorization":"Bearer S"}', body: "payload" });
    const jobs = JSON.stringify(await jobsForProbes());
    expect(jobs).toContain("secret-target.test"); expect(jobs).not.toContain("u:p"); expect(jobs).not.toContain("Bearer S"); expect(jobs).not.toContain("payload");
    expect((await jobsRoute(new Request("http://x/api/probe/jobs", { headers: { authorization: `Bearer ${token}` } }))).status).toBe(200);
    expect((await jobsRoute(new Request("http://x/api/probe/jobs"))).status).toBe(401);
  });

  it("majority vote: one failing region is degraded, most failing is down", async () => {
    setSetting("hubRegion", "Paris");
    const a = await createProbe("a", "Frankfurt"), b = await createProbe("b", "Virginia");
    let m = await mk({ name: "multi", multi: true });
    await saveLocation(m.id, a.probe.id, { up: true, latency: 40 }); await saveLocation(m.id, b.probe.id, { up: true, latency: 90 });
    await recordResult(m, { up: false, latency: null, error: "connect ECONNREFUSED" }); m = await get(m.id);
    expect(m.status).toBe("degraded"); expect(m.lastError).toContain("Failing from Paris");
    // a second region fails: majority down
    const res = await resultsRoute(new Request("http://x/api/probe/results", { method: "POST", headers: { authorization: `Bearer ${b.token}` }, body: JSON.stringify([{ monitorId: m.id, up: false, error: "timeout" }]) }));
    expect((await res.json()).accepted).toBe(1);
    expect((await get(m.id)).status).toBe("down");
    expect((await get(m.id)).lastError).toMatch(/2\/3 locations/);
    // hub recovers: back to degraded (only one region left failing)
    await recordResult(await get(m.id), { up: true, latency: 20 }); expect((await get(m.id)).status).toBe("degraded");
    await saveLocation(m.id, b.probe.id, { up: true, latency: 50 });
    const q = await quorum(m.id, 60); expect(q.up).toBe(true);
    const row = (await db.select().from(probeResults).where(eq(probeResults.monitorId, m.id))).find((r) => r.probeId === HUB);
    expect(row?.up).toBe(true);
  });

  it("ignores stale probe votes and unknown monitors", async () => {
    const p = await createProbe("c", "Tokyo");
    const m = await mk({ multi: true });
    await saveLocation(m.id, p.probe.id, { up: false, latency: null, error: "x" }, Date.now() - 3600000);
    expect((await quorum(m.id, 60)).locations).toBe(0);
    const res = await resultsRoute(new Request("http://x/api/probe/results", { method: "POST", headers: { authorization: `Bearer ${p.token}` }, body: JSON.stringify([{ monitorId: "ghost", up: false }]) }));
    expect((await res.json()).accepted).toBe(0);
  });

  it("status page exposes per-region results", async () => {
    const m = await mk({ name: "regions", multi: true });
    const p = await createProbe("d", "Sydney");
    await saveLocation(m.id, p.probe.id, { up: true, latency: 210 });
    await recordResult(m, { up: true, latency: 30 });
    await savePage(null, { title: "Reg", slug: "reg", groups: [{ name: "g", monitorIds: [m.id] }] });
    const d = await getStatusPageData("reg");
    const mon = (d!.groups[0].monitors as { regions: { name: string; up: boolean }[] }[])[0];
    expect(mon.regions.map((r) => r.name).sort()).toEqual(["Paris", "Sydney"]);
  });
});

import { landDots, CITIES } from "@/lib/world";
describe("world map", () => {
  it("rasterises land and exposes coordinates of check locations on the status page", async () => {
    const dots = landDots(3);
    expect(dots.length).toBeGreaterThan(500);
    const has = (lon: number, lat: number) => dots.some(([x, y]) => Math.abs(x - lon) <= 2 && Math.abs(y - lat) <= 2);
    expect(has(2, 48)).toBe(true);      // France
    expect(has(-100, 40)).toBe(true);   // USA
    expect(has(-30, 0)).toBe(false);    // Atlantic
    expect(has(-150, -20)).toBe(false); // Pacific
    expect(CITIES.every((c) => Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180)).toBe(true);
    setSetting("hubRegion", "Paris"); setSetting("hubLat", "48.86"); setSetting("hubLon", "2.35");
    const p = await createProbe("tok", "Tokyo", 35.68, 139.69);
    expect((await createProbe("bad", "Nowhere", 999, "x")).probe.lat).toBeNull();
    const m = await mk({ name: "mapped", multi: true });
    await saveLocation(m.id, p.probe.id, { up: false, latency: null, error: "x" });
    await recordResult(m, { up: true, latency: 30 });
    await savePage(null, { title: "Map", slug: "map", groups: [{ name: "g", monitorIds: [m.id] }] });
    const d = await getStatusPageData("map");
    expect(d!.locations.map((l) => [l.name, l.up]).sort()).toEqual([["Paris", true], ["Tokyo", false]]);
  });
});
