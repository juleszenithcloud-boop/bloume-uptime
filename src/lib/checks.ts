import net from "node:net";
import crypto from "node:crypto";
import { PROTOCOL_CHECKS } from "./checks-protocols";
import tls from "node:tls";
import { spawn } from "node:child_process";
import dns from "node:dns/promises";
import { Agent } from "undici";
import { matchStatus, parseHeaders } from "./utils";

const insecureAgent = new Agent({ connect: { rejectUnauthorized: false } });

export type CheckInput = {
  type: string; target: string; port: number | null; method: string; headers: string; body: string;
  expectedStatus: string; keyword: string; timeoutMs: number;
  watchContent?: boolean; secHeaders?: boolean; badKeyword?: string; jsonPath?: string; jsonExpected?: string; basicAuth?: string; insecure?: boolean; followRedirects?: boolean;
};
export type CheckResult = { up: boolean; latency: number | null; code?: number; error?: string; sslExpiresAt?: number; info?: string; certPrint?: string; contentHash?: string };

export function tcpCheck(host: string, port: number, timeoutMs: number): Promise<CheckResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    const s = net.connect({ host, port });
    let done = false;
    const fin = (r: CheckResult) => { if (!done) { done = true; s.destroy(); resolve(r); } };
    s.setTimeout(timeoutMs, () => fin({ up: false, latency: null, error: `Timeout after ${timeoutMs}ms` }));
    s.once("connect", () => fin({ up: true, latency: Date.now() - start }));
    s.once("error", (e) => fin({ up: false, latency: null, error: e.message }));
  });
}

export function sslInfo(host: string, port: number, timeoutMs: number): Promise<{ expires?: number; print?: string }> {
  return new Promise((resolve) => {
    const s = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: timeoutMs }, () => {
      const c = s.getPeerCertificate();
      s.end();
      resolve({ expires: c?.valid_to ? new Date(c.valid_to).getTime() : undefined, print: c?.fingerprint256 });
    });
    s.once("error", () => resolve({}));
    s.once("timeout", () => { s.destroy(); resolve({}); });
  });
}

/** Common security headers the response lacks. */
export function missingHeaders(h: Headers, https: boolean): string {
  const missing = [
    https && !h.get("strict-transport-security") && "Strict-Transport-Security",
    !h.get("content-security-policy") && "Content-Security-Policy",
    h.get("x-content-type-options") !== "nosniff" && "X-Content-Type-Options",
    !h.get("x-frame-options") && !h.get("content-security-policy")?.includes("frame-ancestors") && "X-Frame-Options",
    !h.get("referrer-policy") && "Referrer-Policy",
  ].filter(Boolean);
  return missing.length ? `Missing security headers: ${missing.join(", ")}` : "All common security headers are present";
}

export async function httpCheck(i: CheckInput): Promise<CheckResult> {
  let url: URL;
  try { url = new URL(i.target); } catch { return { up: false, latency: null, error: "Invalid URL" }; }
  if (!/^https?:$/.test(url.protocol)) return { up: false, latency: null, error: "URL must be http(s)" };
  const method = ["GET", "HEAD", "POST"].includes(i.method) ? i.method : "GET";
  const start = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), i.timeoutMs);
  let res: CheckResult;
  try {
    const headers = parseHeaders(i.headers);
    if (i.basicAuth) headers.authorization = "Basic " + Buffer.from(i.basicAuth).toString("base64");
    const r = await fetch(url, {
      method, headers, redirect: i.followRedirects === false ? "manual" : "follow", signal: ctl.signal,
      body: method === "POST" && i.body ? i.body : undefined, cache: "no-store",
      ...(i.insecure ? { dispatcher: insecureAgent } : {}),
    } as RequestInit);
    let text = "";
    if ((i.keyword || i.badKeyword || i.jsonPath || i.watchContent) && method !== "HEAD") text = await r.text(); else await r.body?.cancel();
    const latency = Date.now() - start;
    if (!matchStatus(r.status, i.expectedStatus)) {
      res = { up: false, latency, code: r.status, error: `Unexpected status ${r.status} (expected ${i.expectedStatus})` };
    } else if (i.badKeyword && text.includes(i.badKeyword)) {
      res = { up: false, latency, code: r.status, error: `Forbidden keyword "${i.badKeyword}" found` };
    } else if (i.jsonPath && !jsonAssert(text, i.jsonPath, i.jsonExpected ?? "")) {
      res = { up: false, latency, code: r.status, error: `JSON assertion failed (${i.jsonPath}${i.jsonExpected ? ` = ${i.jsonExpected}` : ""})` };
    } else if (i.keyword && !text.includes(i.keyword)) {
      res = { up: false, latency, code: r.status, error: `Keyword "${i.keyword}" not found` };
    } else res = { up: true, latency, code: r.status };
    // only a good answer is compared, so that an error page is not reported as a content change
    if (res.up && i.watchContent && method !== "HEAD") res.contentHash = crypto.createHash("sha256").update(text).digest("hex");
    if (i.secHeaders) res.info = missingHeaders(r.headers, url.protocol === "https:");
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    const cause = e instanceof Error && (e.cause as Error | undefined)?.message;
    res = { up: false, latency: null, error: aborted ? `Timeout after ${i.timeoutMs}ms` : cause || (e as Error).message };
  } finally { clearTimeout(timer); }
  if (url.protocol === "https:") {
    const cert = await sslInfo(url.hostname, Number(url.port) || 443, Math.min(i.timeoutMs, 5000));
    res.sslExpiresAt = cert.expires;
    res.certPrint = cert.print;
  }
  return res;
}

/** Read a dotted path like `data.items[0].status` from a JSON string and compare it (string equality; empty expected = must exist). */
export function jsonGet(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean)) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}
export function jsonAssert(text: string, path: string, expected: string): boolean {
  try {
    const v = jsonGet(JSON.parse(text), path);
    return expected === "" ? v !== undefined && v !== null : String(v) === expected;
  } catch { return false; }
}

export async function dnsCheck(host: string, recordType: string, expected: string, timeoutMs: number): Promise<CheckResult> {
  const start = Date.now();
  const resolver = new dns.Resolver({ timeout: timeoutMs, tries: 1 });
  try {
    const rt = ["A", "AAAA", "CNAME", "MX", "TXT", "NS"].includes(recordType) ? recordType : "A";
    const recs = (await resolver.resolve(host, rt as "A")) as unknown[];
    const flat = recs.map((r) => (typeof r === "string" ? r : Array.isArray(r) ? r.join("") : (r as { exchange?: string }).exchange ?? JSON.stringify(r)));
    const latency = Date.now() - start;
    if (!flat.length) return { up: false, latency, error: "No DNS records" };
    if (expected && !flat.some((x) => x.includes(expected))) return { up: false, latency, error: `DNS ${rt} does not contain "${expected}" (got ${flat.slice(0, 3).join(", ")})` };
    return { up: true, latency };
  } catch (e) { return { up: false, latency: null, error: `DNS error: ${(e as Error).message}` }; }
}

/** Domain registration expiry through RDAP (rdap.org redirects to the right registry). */
export async function domainCheck(domain: string, thresholdDays: string, timeoutMs: number): Promise<CheckResult> {
  const d = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return { up: false, latency: null, error: "Invalid domain" };
  const start = Date.now();
  try {
    const r = await fetch(`https://rdap.org/domain/${encodeURIComponent(d)}`, { headers: { accept: "application/rdap+json" }, redirect: "follow", signal: AbortSignal.timeout(Math.max(timeoutMs, 15000)) });
    const latency = Date.now() - start;
    if (!r.ok) return { up: false, latency, error: `RDAP lookup failed (HTTP ${r.status}); the TLD may not support RDAP` };
    const j = (await r.json()) as { events?: { eventAction?: string; eventDate?: string }[] };
    const exp = j.events?.find((e) => e.eventAction === "expiration")?.eventDate;
    const at = exp ? new Date(exp).getTime() : NaN;
    if (!Number.isFinite(at)) return { up: false, latency, error: "No expiration date found in RDAP data" };
    const days = Math.floor((at - Date.now()) / 86400000), limit = Math.max(1, Number(thresholdDays) || 30);
    return days < limit ? { up: false, latency, sslExpiresAt: at, error: `Domain expires in ${Math.max(0, days)} day(s)` } : { up: true, latency, sslExpiresAt: at };
  } catch (e) { return { up: false, latency: null, error: `RDAP error: ${(e as Error).message}` }; }
}

export type FlowStep = { name?: string; method?: string; url: string; headers?: Record<string, string>; body?: string; expectStatus?: string; extract?: Record<string, string>; assert?: { path: string; equals?: string } };
export function parseFlow(raw: string): FlowStep[] {
  let steps: unknown;
  try { steps = JSON.parse(raw); } catch { throw new Error("Invalid flow definition"); }
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 10) throw new Error("Invalid flow definition");
  for (const s of steps as FlowStep[]) { if (!s || typeof s.url !== "string" || !/^https?:\/\//i.test(s.url) && !/^\{\{/.test(s.url)) throw new Error("Invalid flow definition"); }
  return steps as FlowStep[];
}

/** Multi-step HTTP scenario: each step may extract values (JSON path) used as {{var}} in later steps, and assert on the response. */
export async function flowCheck(raw: string, timeoutMs: number, insecure = false): Promise<CheckResult> {
  let steps: FlowStep[];
  try { steps = parseFlow(raw); } catch (e) { return { up: false, latency: null, error: (e as Error).message }; }
  const vars: Record<string, string> = {};
  const sub = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "");
  const start = Date.now();
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i], label = `Step ${i + 1}${st.name ? ` "${st.name}"` : ""}`;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const url = sub(st.url);
      if (!/^https?:\/\//i.test(url)) return { up: false, latency: null, error: `${label}: invalid URL` };
      const method = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(String(st.method).toUpperCase()) ? String(st.method).toUpperCase() : "GET";
      const headers = Object.fromEntries(Object.entries(st.headers ?? {}).map(([k, v]) => [k, sub(String(v))]));
      const r = await fetch(url, { method, headers, body: ["GET", "HEAD"].includes(method) || st.body == null ? undefined : sub(String(st.body)), redirect: "follow", signal: ctl.signal, cache: "no-store",
        ...(insecure ? { dispatcher: insecureAgent } : {}) } as RequestInit);
      const text = await r.text();
      if (!matchStatus(r.status, st.expectStatus ?? "200-299")) return { up: false, latency: Date.now() - start, code: r.status, error: `${label}: unexpected status ${r.status}` };
      if (st.extract || st.assert) {
        let json: unknown; try { json = JSON.parse(text); } catch { json = undefined; }
        for (const [name, path] of Object.entries(st.extract ?? {})) {
          const v = jsonGet(json, path);
          if (v === undefined || v === null) return { up: false, latency: Date.now() - start, error: `${label}: "${path}" not found in the response` };
          vars[name] = String(v);
        }
        if (st.assert && !jsonAssert(text, st.assert.path, st.assert.equals ?? "")) return { up: false, latency: Date.now() - start, error: `${label}: assertion on "${st.assert.path}" failed` };
      }
    } catch (e) {
      return { up: false, latency: null, error: `${label}: ${(e as Error).name === "AbortError" ? `timeout after ${timeoutMs}ms` : (e as Error).message}` };
    } finally { clearTimeout(timer); }
  }
  return { up: true, latency: Date.now() - start };
}

const HOST_RE = /^[a-zA-Z0-9.\-:_\[\]]+$/;

export async function pingCheck(host: string, timeoutMs: number, port: number | null): Promise<CheckResult> {
  if (!HOST_RE.test(host)) return { up: false, latency: null, error: "Invalid host" };
  const win = process.platform === "win32";
  const args = win ? ["-n", "1", "-w", String(timeoutMs), host] : ["-c", "1", "-W", String(Math.max(1, Math.ceil(timeoutMs / 1000))), host];
  const start = Date.now();
  const icmp = await new Promise<CheckResult | null>((resolve) => {
    let out = "";
    let p;
    try { p = spawn("ping", args, { stdio: ["ignore", "pipe", "ignore"] }); } catch { return resolve(null); }
    p.stdout.on("data", (d) => (out += d));
    p.once("error", () => resolve(null)); // ping binary missing -> fallback
    const kill = setTimeout(() => p.kill(), timeoutMs + 2000);
    p.once("close", (code) => {
      clearTimeout(kill);
      const m = out.match(/time[=<]\s*([\d.]+)\s*ms/i);
      if (code === 0) return resolve({ up: true, latency: m ? Math.round(parseFloat(m[1])) : Date.now() - start });
      // Containers without CAP_NET_RAW: ping exits 2 w/ permission error -> fallback; real loss -> down
      if (/operation not permitted|permission denied|socket/i.test(out) || code === 2 && !out) return resolve(null);
      resolve({ up: false, latency: null, error: "Host unreachable (ICMP)" });
    });
  });
  if (icmp) return icmp;
  for (const p of port ? [port] : [443, 80]) {
    const r = await tcpCheck(host, p, timeoutMs);
    if (r.up) return r;
  }
  return { up: false, latency: null, error: "Host unreachable (TCP fallback)" };
}

export async function runCheck(i: CheckInput): Promise<CheckResult> {
  switch (i.type) {
    case "http": return httpCheck(i);
    case "tcp": return i.port ? tcpCheck(i.target, i.port, i.timeoutMs) : { up: false, latency: null, error: "Port required" };
    case "flow": return flowCheck(i.body, i.timeoutMs, i.insecure);
    case "domain": return domainCheck(i.target, i.keyword, i.timeoutMs);
    case "dns": return dnsCheck(i.target, i.method, i.keyword, i.timeoutMs);
    case "ping": return pingCheck(i.target, i.timeoutMs, i.port);
    default: return PROTOCOL_CHECKS[i.type]?.(i) ?? { up: false, latency: null, error: `Unsupported type ${i.type}` };
  }
}
