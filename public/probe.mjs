#!/usr/bin/env node
// Bloume Uptime remote probe — single file, no dependencies, Node.js 18+.
//   HUB_URL=https://status.example.com PROBE_TOKEN=bu_probe_xxx node probe.mjs
// It asks the hub which multi-location monitors to run, checks them from THIS server, and reports back.
// Credentials (headers, basic auth, bodies) are never sent to probes, so only reachability is tested.
import net from "node:net";
import dns from "node:dns/promises";
import { spawn } from "node:child_process";

const HUB = (process.env.HUB_URL || "").replace(/\/$/, "");
const TOKEN = process.env.PROBE_TOKEN || "";
if (!HUB || !TOKEN) { console.error("Set HUB_URL and PROBE_TOKEN"); process.exit(1); }
const headers = { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" };
const lastRun = new Map();

const match = (code, spec) => (spec || "200-299").split(",").some((p) => { const m = p.trim().match(/^(\d{3})(?:-(\d{3}))?$/); return m && code >= +m[1] && code <= +(m[2] || m[1]); });
const tcp = (host, port, ms) => new Promise((res) => { const t = Date.now(), s = net.connect({ host, port }); const f = (r) => { s.destroy(); res(r); };
  s.setTimeout(ms, () => f({ up: false, error: `timeout after ${ms}ms` })); s.once("connect", () => f({ up: true, latency: Date.now() - t })); s.once("error", (e) => f({ up: false, error: e.message })); });

async function run(j) {
  const t0 = Date.now();
  try {
    if (j.type === "http") {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), j.timeoutMs);
      const r = await fetch(j.target, { method: ["GET", "HEAD", "POST"].includes(j.method) ? j.method : "GET", redirect: j.followRedirects === false ? "manual" : "follow", signal: ctl.signal }).finally(() => clearTimeout(timer));
      const text = j.keyword || j.badKeyword ? await r.text() : (await r.body?.cancel(), "");
      const latency = Date.now() - t0;
      if (!match(r.status, j.expectedStatus)) return { up: false, latency, error: `Unexpected status ${r.status}` };
      if (j.badKeyword && text.includes(j.badKeyword)) return { up: false, latency, error: "Forbidden keyword found" };
      if (j.keyword && !text.includes(j.keyword)) return { up: false, latency, error: `Keyword "${j.keyword}" not found` };
      return { up: true, latency };
    }
    if (j.type === "tcp") return await tcp(j.target, j.port, j.timeoutMs);
    if (j.type === "ping") {
      if (!/^[a-zA-Z0-9.\-:_]+$/.test(j.target)) return { up: false, error: "Invalid host" };
      const win = process.platform === "win32";
      const ok = await new Promise((res) => { const p = spawn("ping", win ? ["-n", "1", "-w", String(j.timeoutMs), j.target] : ["-c", "1", "-W", String(Math.ceil(j.timeoutMs / 1000)), j.target], { stdio: "ignore" }); p.on("error", () => res(null)); p.on("close", (c) => res(c === 0)); });
      if (ok !== null) return ok ? { up: true, latency: Date.now() - t0 } : { up: false, error: "Host unreachable (ICMP)" };
      for (const port of j.port ? [j.port] : [443, 80]) { const r = await tcp(j.target, port, j.timeoutMs); if (r.up) return r; }
      return { up: false, error: "Host unreachable (TCP fallback)" };
    }
    if (j.type === "dns") {
      const recs = await new dns.Resolver({ timeout: j.timeoutMs, tries: 1 }).resolve(j.target, ["A", "AAAA", "CNAME", "MX", "TXT", "NS"].includes(j.method) ? j.method : "A");
      const flat = recs.map((x) => (typeof x === "string" ? x : Array.isArray(x) ? x.join("") : x.exchange ?? JSON.stringify(x)));
      return !flat.length ? { up: false, error: "No DNS records" } : j.keyword && !flat.some((x) => x.includes(j.keyword)) ? { up: false, error: "DNS value mismatch" } : { up: true, latency: Date.now() - t0 };
    }
    return { up: false, error: `Unsupported type ${j.type}` };
  } catch (e) { return { up: false, error: e.name === "AbortError" ? `timeout after ${j.timeoutMs}ms` : e.message }; }
}

async function loop() {
  try {
    const r = await fetch(`${HUB}/api/probe/jobs`, { headers });
    if (!r.ok) throw new Error(`hub answered ${r.status}`);
    const { jobs } = await r.json();
    const due = jobs.filter((j) => Date.now() - (lastRun.get(j.id) ?? 0) >= j.intervalSec * 1000);
    const results = await Promise.all(due.map(async (j) => { lastRun.set(j.id, Date.now()); return { monitorId: j.id, ...(await run(j)) }; }));
    if (results.length) { await fetch(`${HUB}/api/probe/results`, { method: "POST", headers, body: JSON.stringify(results) }); console.log(new Date().toISOString(), `reported ${results.length} result(s)`); }
  } catch (e) { console.error(new Date().toISOString(), "error:", e.message); }
}
console.log(`Bloume probe started → ${HUB}`);
await loop();
setInterval(loop, 15000);
