import net from "node:net";
import tls from "node:tls";
import { spawn } from "node:child_process";
import dns from "node:dns/promises";
import { Agent } from "undici";
import { matchStatus, parseHeaders } from "./utils";

const insecureAgent = new Agent({ connect: { rejectUnauthorized: false } });

export type CheckInput = {
  type: string; target: string; port: number | null; method: string; headers: string; body: string;
  expectedStatus: string; keyword: string; timeoutMs: number;
  badKeyword?: string; jsonPath?: string; jsonExpected?: string; basicAuth?: string; insecure?: boolean; followRedirects?: boolean;
};
export type CheckResult = { up: boolean; latency: number | null; code?: number; error?: string; sslExpiresAt?: number };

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

export function sslExpiry(host: string, port: number, timeoutMs: number): Promise<number | undefined> {
  return new Promise((resolve) => {
    const s = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: timeoutMs }, () => {
      const c = s.getPeerCertificate();
      s.end();
      resolve(c?.valid_to ? new Date(c.valid_to).getTime() : undefined);
    });
    s.once("error", () => resolve(undefined));
    s.once("timeout", () => { s.destroy(); resolve(undefined); });
  });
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
    if ((i.keyword || i.badKeyword || i.jsonPath) && method !== "HEAD") text = await r.text(); else await r.body?.cancel();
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
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    const cause = e instanceof Error && (e.cause as Error | undefined)?.message;
    res = { up: false, latency: null, error: aborted ? `Timeout after ${i.timeoutMs}ms` : cause || (e as Error).message };
  } finally { clearTimeout(timer); }
  if (url.protocol === "https:") {
    res.sslExpiresAt = await sslExpiry(url.hostname, Number(url.port) || 443, Math.min(i.timeoutMs, 5000));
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
    case "dns": return dnsCheck(i.target, i.method, i.keyword, i.timeoutMs);
    case "ping": return pingCheck(i.target, i.timeoutMs, i.port);
    default: return { up: false, latency: null, error: `Unsupported type ${i.type}` };
  }
}
