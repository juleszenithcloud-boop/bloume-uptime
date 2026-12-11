// End-to-end API smoke test: boots a real server on a temp DB and exercises the main user journey.
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const PORT = process.env.E2E_PORT || "3199";
const BASE = `http://127.0.0.1:${PORT}`;
const db = path.join(os.tmpdir(), `bu-e2e-${Date.now()}.db`);
const srv = spawn(process.execPath, ["scripts/start.mjs"], { env: { ...process.env, PORT, DATABASE_PATH: db }, stdio: "ignore" });
let cookie = "";
let failed = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(method, url, body, headers = {}) {
  const r = await fetch(BASE + url, { method, redirect: "manual", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get("set-cookie"); if (sc && url.includes("/api/setup") || (sc && url.includes("/login"))) cookie = sc.split(";")[0];
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}
const anon = (url, opt = {}) => fetch(BASE + url, { redirect: "manual", ...opt });
function check(name, ok) { console.log(`${ok ? "✓" : "✗"} ${name}`); if (!ok) failed++; }

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE + "/api/health")).ok) break; } catch {} await sleep(500); }
  check("health", (await call("GET", "/api/health")).status === 200);
  check("unauthenticated API is rejected", (await call("GET", "/api/monitors")).status === 401);
  check("setup creates admin", (await call("POST", "/api/setup", { email: "admin@e2e.io", password: "password123" })).status === 200);
  check("setup is locked afterwards", (await call("POST", "/api/setup", { email: "x@e2e.io", password: "password123" })).status === 403);
  const m = await call("POST", "/api/monitors", { name: "Self", type: "http", target: `${BASE}/api/health`, keyword: "ok" });
  check("monitor created", m.status === 201);
  let up = false;
  for (let i = 0; i < 20 && !up; i++) { await sleep(500); up = (await call("GET", `/api/monitors/${m.json.id}`)).json?.monitor?.status === "up"; }
  check("monitor goes UP", up);
  const bad = await call("POST", "/api/monitors", { name: "Bad", type: "tcp", target: "127.0.0.1", port: 1, retries: 0 });
  check("TCP monitor to closed port is DOWN", await (async () => { for (let i = 0; i < 20; i++) { await sleep(500); if ((await call("GET", `/api/monitors/${bad.json.id}`)).json?.monitor?.status === "down") return true; } return false; })());
  const p = await call("POST", "/api/status-pages", { title: "E2E", slug: "e2e", theme: "light", layout: "cards", isHome: true, groups: [{ name: "Core", monitorIds: [m.json.id, bad.json.id] }] });
  check("status page created", p.status === 201);
  const page = await call("GET", "/status/e2e");
  check("public page renders", page.status === 200 && page.text.includes("E2E") && page.text.includes("Self"));
  check("home page shows status page", (await call("GET", "/")).text.includes("E2E"));
  check("public JSON + CORS", (await call("GET", "/api/public/status/e2e")).json?.groups?.[0]?.monitors?.length === 2);
  check("RSS feed", (await call("GET", "/api/public/status/e2e/feed")).text.includes("<rss"));
  check("status badge", (await call("GET", "/api/public/badge/e2e")).text.includes("<svg"));
  check("monitor badge", (await call("GET", `/api/public/badge/monitor/${m.json.id}`)).text.includes("<svg"));
  check("widget script", (await call("GET", "/api/public/widget/e2e")).text.includes("bloume-status"));
  const inc = await call("POST", "/api/incidents", { title: "E2E incident", impact: "minor", message: "Looking" });
  check("incident created and shown", inc.status === 201 && (await call("GET", "/status/e2e")).text.includes("E2E incident"));
  check("incident resolved", (await call("PATCH", `/api/incidents/${inc.json.id}`, { status: "resolved", message: "Done" })).status === 200);
  check("subscribe", (await call("POST", "/api/public/subscribe", { slug: "e2e", email: "visitor@e2e.io" })).status === 200);
  check("maintenance window", (await call("POST", "/api/maintenance", { title: "Upgrade", startsAt: Date.now() + 3600000, endsAt: Date.now() + 7200000, monitorIds: [] })).status === 201);
  const key = await call("POST", "/api/api-keys", { name: "e2e" });
  const auth = { authorization: `Bearer ${key.json.key}`, cookie: "" };
  const saved = cookie; cookie = "";
  check("API key auth + metrics", (await call("GET", "/api/metrics", null, auth)).text.includes("bloume_monitor_up"));
  check("SLA csv", (await call("GET", "/api/reports/sla", null, auth)).text.startsWith("monitor,"));
  cookie = saved;
  const exp = await call("GET", "/api/export");
  check("export / import round-trip", exp.status === 200 && (await call("POST", "/api/import", exp.json)).json?.monitors === 2);
  const priv = await call("POST", "/api/status-pages", { title: "Secret Page", slug: "secret", accessPassword: "hunter2-pass", groups: [{ name: "g", monitorIds: [m.json.id] }] });
  check("private page created (password not leaked)", priv.status === 201 && !JSON.stringify(priv.json).includes("$2"));
  const listed = await call("GET", "/api/status-pages");
  check("password hash never returned by admin API", !listed.text.includes("$2") && listed.json.some((p) => p.slug === "secret" && p.hasPassword));
  const locked = await (await anon("/status/secret")).text();
  check("private page shows unlock form, not data", locked.includes("private") && !locked.includes("Self"));
  check("private JSON/RSS/ICS are 401", (await anon("/api/public/status/secret")).status === 401 && (await anon("/api/public/status/secret/feed")).status === 401 && (await anon("/api/public/status/secret/ics")).status === 401);
  check("wrong page password rejected", (await anon("/api/public/unlock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: "secret", password: "nope" }) })).status === 401);
  const ok = await anon("/api/public/unlock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: "secret", password: "hunter2-pass" }) });
  const pc = (ok.headers.get("set-cookie") || "").split(";")[0];
  check("correct password unlocks", ok.status === 200 && pc.startsWith("bu-pg-secret="));
  check("unlocked visitor sees the page", (await (await anon("/status/secret", { headers: { cookie: pc } })).text()).includes("Self"));
  check("ICS maintenance feed", (await anon("/api/public/status/e2e/ics")).headers.get("content-type")?.includes("calendar"));
  check("DNS monitor + tags", (await call("POST", "/api/monitors", { name: "DNS", type: "dns", target: "localhost", method: "A", tags: "Prod, eu" })).json?.tags === "prod,eu");
  check("Uptime Kuma import", (await call("POST", "/api/import", { monitorList: [{ id: 1, name: "From Kuma", type: "http", url: "https://example.com", interval: 60 }] })).json?.monitors === 1);
  // --- v1.5 features ---
  const flow = await call("POST", "/api/monitors", { name: "Flow", type: "flow", body: JSON.stringify([{ name: "health", url: `${BASE}/api/health`, assert: { path: "status", equals: "ok" } }]) });
  check("flow monitor created", flow.status === 201);
  check("bad flow definition rejected", (await call("POST", "/api/monitors", { name: "BadFlow", type: "flow", body: "nope" })).status === 400);
  check("flow monitor goes UP", await (async () => { for (let i = 0; i < 20; i++) { await sleep(500); if ((await call("GET", `/api/monitors/${flow.json.id}`)).json?.monitor?.status === "up") return true; } return false; })());
  check("domain expiry monitor created", (await call("POST", "/api/monitors", { name: "Domain", type: "domain", target: "example.com", keyword: "30", intervalSec: 86400 })).status === 201);
  const multi = await call("POST", "/api/monitors", { name: "Multi", type: "http", target: `${BASE}/api/health`, multi: true });
  const probe = await call("POST", "/api/probes", { name: "e2e-probe", region: "Mars" });
  check("probe created with a one-time token", probe.status === 201 && probe.json.token.startsWith("bu_probe_"));
  const pj = await anon("/api/probe/jobs", { headers: { authorization: `Bearer ${probe.json.token}` } });
  check("probe fetches jobs (multi monitors only)", pj.status === 200 && (await pj.json()).jobs.some((j) => j.id === multi.json.id));
  check("probe jobs refuse bad tokens", (await anon("/api/probe/jobs", { headers: { authorization: "Bearer bu_probe_x" } })).status === 401);
  const pr = await anon("/api/probe/results", { method: "POST", headers: { authorization: `Bearer ${probe.json.token}`, "content-type": "application/json" }, body: JSON.stringify([{ monitorId: multi.json.id, up: true, latency: 12 }]) });
  check("probe reports results", (await pr.json()).accepted === 1);
  await sleep(1500);
  const ov = await call("GET", "/api/overview");
  const alert = ov.json.alerts.find((a) => a.monitor === "Bad");
  check("open alert exists for the DOWN monitor", !!alert);
  check("alert can be acknowledged from the dashboard", (await call("POST", `/api/alerts/${alert.id}/ack`)).status === 200);
  check("ack link rejects invalid tokens", (await anon("/api/ack?token=" + "x".repeat(32))).status === 404);
  const hook = await call("POST", "/api/notifications", { name: "hook", type: "webhook", config: { url: "http://127.0.0.1:9/none" } });
  check("escalation policy saved", (await call("PUT", "/api/escalation", { steps: [{ channelId: hook.json.id, afterMin: 10 }, { channelId: "ghost", afterMin: 5 }] })).json?.length === 1);
  const tv = await call("POST", "/api/tv-token", { action: "regenerate" });
  check("TV mode page renders with the secret link only", (await anon(`/tv/${tv.json.token}`)).status === 200 && (await anon("/tv/not-the-token")).status === 404);
  const sse = new AbortController();
  const stream = await fetch(BASE + "/api/public/status/e2e/stream", { signal: sse.signal });
  const chunk = new TextDecoder().decode((await stream.body.getReader().read()).value);
  sse.abort();
  check("live status stream (SSE) connects", stream.headers.get("content-type")?.includes("text/event-stream") && chunk.includes("hello"));
  check("PDF report", (await call("GET", "/api/reports/sla-pdf")).text.startsWith("%PDF-"));
  { const pk = await call("GET", "/api/push-sub"); if (typeof pk.json?.publicKey !== "string") console.log("PK", pk.status, pk.text?.slice(0,300)); check("push key endpoint", typeof pk.json?.publicKey === "string"); }
  check("service worker is served", (await anon("/sw.js")).status === 200 && (await anon("/probe.mjs")).status === 200);

  const noKey = await call("POST", "/api/ai/review", {});
  check("AI endpoint without a key returns a clear 400", noKey.status === 400 && /not configured/.test(noKey.json?.error ?? ""));
  const withKey = await call("PUT", "/api/settings", { geminiKey: "AIzaFakeKeyForE2E" });
  check("Gemini key is stored but never returned", withKey.status === 200 && withKey.json.geminiConfigured === true && !JSON.stringify((await call("GET", "/api/settings")).json).includes("AIzaFake"));
  check("Gemini key can be removed", (await call("PUT", "/api/settings", { geminiKey: "" })).json?.geminiConfigured === false);
  check("create viewer", (await call("POST", "/api/users", { email: "viewer@e2e.io", password: "password123", role: "viewer" })).status === 201);
  cookie = "";
  check("wrong password rejected", (await call("POST", "/api/auth/login", { email: "viewer@e2e.io", password: "nope" })).status === 401);
  await call("POST", "/api/auth/login", { email: "viewer@e2e.io", password: "password123" });
  check("viewer can read", (await call("GET", "/api/monitors")).status === 200);
  check("viewer cannot download backup / export / secrets", (await call("GET", "/api/backup")).status === 403 && (await call("GET", "/api/export")).status === 403 && (await call("GET", "/api/notifications")).status === 403 && (await call("GET", "/api/api-keys")).status === 403);
  const vm = await call("GET", "/api/monitors");
  check("viewer sees no push tokens / credentials", vm.json.every((x) => x.pushToken === "" && x.basicAuth === ""));
  check("viewer cannot use AI endpoints", (await call("POST", "/api/ai/review", {})).status === 403);
  check("viewer cannot manage probes / TV / escalation", (await call("GET", "/api/probes")).status === 403 && (await call("GET", "/api/tv-token")).status === 403 && (await call("GET", "/api/escalation")).status === 403);
  check("viewer cannot write", (await call("POST", "/api/monitors", { name: "x", type: "ping", target: "localhost" })).status === 403);
  check("dashboard page renders for session", (await call("GET", "/dashboard")).status === 200);
} catch (e) { console.error(e); failed++; }
srv.kill();
await sleep(500);
for (const f of [db, db + "-wal", db + "-shm"]) try { fs.unlinkSync(f); } catch {}
console.log(failed ? `\n${failed} check(s) failed` : "\nE2E passed");
process.exit(failed ? 1 : 0);
