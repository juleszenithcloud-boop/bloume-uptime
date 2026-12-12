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
    for (let i = 0; i < 2; i++) { await recordResult(m, { up: false, latency: null, error: "x" }); m = await get(m.id); expect(m.status).toBe("up"); }
    await recordResult(m, { up: false, latency: null, error: "x" }); m = await get(m.id);
    expect(m.status).toBe("down");
    await recordResult(m, { up: true, latency: 5 }); m = await get(m.id);
    expect(m.status).toBe("up"); expect(m.failCount).toBe(0);
  });
  it("slow responses become degraded, and count as up for uptime", async () => {
    let m = await mk({ slowMs: 100 });
    await recordResult(m, { up: true, latency: 500 }); m = await get(m.id);
    expect(m.status).toBe("degraded");
    await recordResult(m, { up: true, latency: 20 }); m = await get(m.id);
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

import { sendToChannel } from "@/lib/notify";
import { openAlert, resolveAlerts, ackAlert, processEscalations, setPolicy, getPolicy, ackUrl } from "@/lib/escalation";
import { domainCheck } from "@/lib/checks";
import { slaPdf } from "@/lib/pdf";
import { channels, alerts } from "@/db";
import { vi } from "vitest";
import { setSetting as _set } from "@/lib/settings";

describe("v1.5 channels, escalation, domain, pdf", () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const stub = (status = 200, json: unknown = {}) => vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { calls.push({ url: String(url), init }); return new Response(JSON.stringify(json), { status }); }));
  const ev = { kind: "down" as const, monitor: "API", monitorId: "m1", target: "https://x.io", message: "boom", at: 1 };

  it("builds Twilio, PagerDuty and Opsgenie requests", async () => {
    calls.length = 0; stub();
    await sendToChannel("sms", { accountSid: "AC1", authToken: "tok", from: "+1", to: "+2" }, ev);
    expect(calls[0].url).toBe("https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json");
    expect(String(calls[0].init.body)).toContain("Body=");
    expect((calls[0].init.headers as Record<string, string>).authorization).toBe("Basic " + Buffer.from("AC1:tok").toString("base64"));
    await sendToChannel("call", { accountSid: "AC1", authToken: "tok", from: "+1", to: "+2" }, { ...ev, message: "<b>&</b>" });
    expect(calls[1].url).toContain("/Calls.json");
    expect(decodeURIComponent(String(calls[1].init.body).replace(/\+/g, " "))).not.toContain("<b>");
    await sendToChannel("pagerduty", { routingKey: "rk" }, ev);
    expect(JSON.parse(String(calls[2].init.body))).toMatchObject({ routing_key: "rk", event_action: "trigger", dedup_key: "bloume-m1" });
    await sendToChannel("pagerduty", { routingKey: "rk" }, { ...ev, kind: "up" });
    expect(JSON.parse(String(calls[3].init.body)).event_action).toBe("resolve");
    await sendToChannel("opsgenie", { apiKey: "k", region: "eu" }, ev);
    expect(calls[4].url).toBe("https://api.eu.opsgenie.com/v2/alerts");
    await sendToChannel("opsgenie", { apiKey: "k" }, { ...ev, kind: "up" });
    expect(calls[5].url).toBe("https://api.opsgenie.com/v2/alerts/bloume-m1/close?identifierType=alias");
    vi.unstubAllGlobals();
  });

  it("opens a GitHub issue on down and closes it on recovery", async () => {
    calls.length = 0; stub(201, { number: 42 });
    const [c] = await db.insert(channels).values({ name: "gh", type: "github", config: "{}" }).returning();
    const cfg = { token: "t", repo: "o/r" };
    await sendToChannel("github", cfg, { ...ev, channelId: c.id });
    expect(calls[0].url).toBe("https://api.github.com/repos/o/r/issues");
    await sendToChannel("github", cfg, { ...ev, kind: "up", channelId: c.id });
    expect(calls.map((x) => x.url)).toEqual(["https://api.github.com/repos/o/r/issues", "https://api.github.com/repos/o/r/issues/42/comments", "https://api.github.com/repos/o/r/issues/42"]);
    expect(JSON.parse(String(calls[2].init.body))).toEqual({ state: "closed" });
    vi.unstubAllGlobals();
  });

  it("escalates unacknowledged outages in order and stops after ack / recovery", async () => {
    calls.length = 0; stub();
    const [hook] = await db.insert(channels).values({ name: "oncall", type: "webhook", config: JSON.stringify({ url: "https://hook.test/1" }) }).returning();
    const [hook2] = await db.insert(channels).values({ name: "boss", type: "webhook", config: JSON.stringify({ url: "https://hook.test/2" }) }).returning();
    setPolicy([{ channelId: hook2.id, afterMin: 30 }, { channelId: hook.id, afterMin: 10 }, { channelId: "ghost", afterMin: 5 }], [hook.id, hook2.id]);
    expect(getPolicy().map((s) => s.afterMin)).toEqual([10, 30]);
    const m = await mk({ name: "esc", status: "down" });
    const t0 = Date.now();
    const a = await openAlert(m.id, t0);
    expect((await openAlert(m.id, t0 + 1)).id).toBe(a.id);
    expect(ackUrl(a.token)).toContain(a.token);
    expect(await processEscalations(t0 + 5 * 60000)).toBe(0);
    expect(await processEscalations(t0 + 11 * 60000)).toBe(1);
    expect(calls.at(-1)!.url).toBe("https://hook.test/1");
    expect(await processEscalations(t0 + 12 * 60000)).toBe(0);
    expect(await processEscalations(t0 + 31 * 60000)).toBe(1);
    expect(calls.at(-1)!.url).toBe("https://hook.test/2");
    const b = await openAlert((await mk({ status: "down" })).id, t0);
    expect(await ackAlert({ token: b.token }, "me", t0 + 1)).toBe(true);
    expect(await processEscalations(t0 + 100 * 60000)).toBe(0);
    await resolveAlerts(m.id, t0 + 40 * 60000);
    expect((await db.select().from(alerts).where(eq(alerts.id, a.id)))[0].resolvedAt).not.toBeNull();
    expect(await ackAlert({ token: "nope" }, "x")).toBe(false);
    vi.unstubAllGlobals(); _set("escalation", "[]");
  });

  it("domain expiry via RDAP", async () => {
    const soon = new Date(Date.now() + 5 * 86400000).toISOString(), far = new Date(Date.now() + 200 * 86400000).toISOString();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ events: [{ eventAction: "expiration", eventDate: soon }] }), { status: 200 })));
    const r1 = await domainCheck("Example.com", "30", 1000);
    expect(r1.up).toBe(false); expect(r1.error).toMatch(/expires in [45] day/);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ events: [{ eventAction: "expiration", eventDate: far }] }), { status: 200 })));
    expect((await domainCheck("example.com", "30", 1000)).up).toBe(true);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    expect((await domainCheck("example.com", "30", 1000)).error).toMatch(/RDAP/);
    expect((await domainCheck("not a domain", "30", 1000)).error).toBe("Invalid domain");
    vi.unstubAllGlobals();
  });

  it("generates a valid PDF report", async () => {
    const pdf = await slaPdf(new Date().toISOString().slice(0, 7));
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1500);
  });
});

import { sendPushAll } from "@/lib/push";
import { pushSubscriptions } from "@/db";
vi.mock("web-push", () => {
  const sent: { endpoint: string; payload: string }[] = [];
  return { default: { generateVAPIDKeys: () => ({ publicKey: "PUB", privateKey: "PRIV" }), sendNotification: async (sub: { endpoint: string }, payload: string) => { if (sub.endpoint.includes("gone")) throw Object.assign(new Error("gone"), { statusCode: 410 }); sent.push({ endpoint: sub.endpoint, payload }); }, __sent: sent } };
});
describe("web push", () => {
  it("delivers to subscribers and prunes expired subscriptions", async () => {
    await db.insert(pushSubscriptions).values([{ endpoint: "https://push.example/ok", p256dh: "k", auth: "a" }, { endpoint: "https://push.example/gone", p256dh: "k", auth: "a" }]);
    expect(await sendPushAll({ title: "t", body: "b", tag: "x" })).toBe(1);
    expect((await db.select().from(pushSubscriptions)).map((s) => s.endpoint)).toEqual(["https://push.example/ok"]);
    const wp = (await import("web-push")).default as unknown as { __sent: { payload: string }[] };
    expect(JSON.parse(wp.__sent[0].payload)).toMatchObject({ title: "t", url: "/dashboard" });
  });
});

import { normalizeStyle, DEFAULT_STYLE, radiusCss } from "@/lib/page-style";
describe("page style", () => {
  it("sanitises style input and persists it through savePage", async () => {
    expect(normalizeStyle("garbage")).toEqual(DEFAULT_STYLE);
    expect(normalizeStyle({ radius: "pill", font: "evil", bg: "red", showTitle: false })).toMatchObject({ radius: "pill", font: "sans", bg: "", showTitle: false });
    expect(radiusCss(normalizeStyle({ radius: "sharp" }), ".x")).toContain("2px");
    const { savePage } = await import("@/lib/pages");
    const { getStatusPageData } = await import("@/lib/stats");
    await savePage(null, { title: "Styled", slug: "styled", style: { radius: "sharp", font: "mono", bg: "#112233", align: "center" }, groups: [] });
    expect((await getStatusPageData("styled"))!.page.style).toMatchObject({ radius: "sharp", font: "mono", bg: "#112233", align: "center" });
    // an update that omits style (e.g. AI reorganisation) keeps it
    const [p] = await db.select().from((await import("@/db")).statusPages).where(eq((await import("@/db")).statusPages.slug, "styled"));
    await savePage(p.id, { title: "Styled 2", slug: "styled", groups: [] });
    expect((await getStatusPageData("styled"))!.page.style.font).toBe("mono");
  });
});

describe("Jira and Linear", () => {
  const log: { url: string; body: any; auth: string }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const route = (h: (url: string, body: any) => unknown) => vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    log.push({ url: String(url), body, auth: String((init.headers as Record<string, string>).authorization) });
    return new Response(JSON.stringify(h(String(url), body) ?? {}), { status: 200 });
  }));
  const base = { kind: "down" as const, monitor: "API", monitorId: "mj", target: "https://x.io", message: "boom", at: 5 };

  it("Jira: creates an issue on down, comments and transitions to Done on recovery", async () => {
    log.length = 0;
    route((url) => (url.endsWith("/issue") ? { key: "OPS-7" } : url.endsWith("/transitions") ? { transitions: [{ id: "11", to: { statusCategory: { key: "indeterminate" } } }, { id: "31", to: { statusCategory: { key: "done" } } }] } : {}));
    const [c] = await db.insert(channels).values({ name: "jira", type: "jira", config: "{}" }).returning();
    const cfg = { domain: "https://Acme.atlassian.net/", email: "a@b.c", token: "tk", project: "OPS" };
    await sendToChannel("jira", cfg, { ...base, channelId: c.id });
    expect(log[0].url).toBe("https://acme.atlassian.net/rest/api/3/issue");
    expect(log[0].auth).toBe("Basic " + Buffer.from("a@b.c:tk").toString("base64"));
    expect(log[0].body.fields).toMatchObject({ project: { key: "OPS" }, issuetype: { name: "Task" } });
    await sendToChannel("jira", cfg, { ...base, kind: "up", channelId: c.id });
    expect(log.slice(1).map((l) => l.url.replace(/^.*\/api\/3/, ""))).toEqual(["/issue/OPS-7/comment", "/issue/OPS-7/transitions", "/issue/OPS-7/transitions"]);
    expect(log.at(-1)!.body).toEqual({ transition: { id: "31" } });
    await expect(sendToChannel("jira", { ...cfg, domain: "not a host" }, base)).rejects.toThrow("Invalid Jira domain");
    vi.unstubAllGlobals();
  });

  it("Linear: resolves the team key, creates an issue, then completes it", async () => {
    log.length = 0;
    route((_u, b) => {
      const q = String(b.query);
      if (q.includes("teams(filter")) return { data: { teams: { nodes: [{ id: "11111111-1111-1111-1111-111111111111" }] } } };
      if (q.includes("issueCreate")) return { data: { issueCreate: { success: true, issue: { id: "iss-1", identifier: "ENG-3" } } } };
      if (q.includes("states")) return { data: { team: { states: { nodes: [{ id: "s1", type: "started" }, { id: "s2", type: "completed" }] } } } };
      return { data: {} };
    });
    const [c] = await db.insert(channels).values({ name: "lin", type: "linear", config: "{}" }).returning();
    const cfg = { token: "lin_api_x", team: "eng" };
    await sendToChannel("linear", cfg, { ...base, monitorId: "ml", channelId: c.id });
    expect(log.every((l) => l.url === "https://api.linear.app/graphql" && l.auth === "lin_api_x")).toBe(true);
    const created = log.find((l) => String(l.body.query).includes("issueCreate"))!;
    expect(created.body.variables.i).toMatchObject({ teamId: "11111111-1111-1111-1111-111111111111", priority: 2 });
    log.length = 0;
    await sendToChannel("linear", cfg, { ...base, monitorId: "ml", kind: "up", channelId: c.id });
    const upd = log.find((l) => String(l.body.query).includes("issueUpdate"))!;
    expect(upd.body.variables).toEqual({ id: "iss-1", s: "s2" });
    log.length = 0;
    await sendToChannel("linear", cfg, { ...base, monitorId: "ml", kind: "up", channelId: c.id }); // nothing tracked any more
    expect(log.length).toBe(0);
    vi.unstubAllGlobals();
  });
});
