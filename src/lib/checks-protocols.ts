// Protocol checks beyond HTTP/TCP/ping/DNS.
import net from "node:net";
import tls from "node:tls";
import dgram from "node:dgram";
import http from "node:http";
import http2 from "node:http2";
import { Client as PgClient } from "pg";
import { WebSocket } from "undici";
import type { CheckInput, CheckResult } from "./checks";

const fail = (error: string, latency: number | null = null): CheckResult => ({ up: false, latency, error });
const msg = (e: unknown) => (e as Error).message || "failed";

/** TCP (or TLS) exchange: `step` sees everything received so far and returns a result once it can decide. */
function talk(host: string, port: number, timeoutMs: number, secure: boolean, step: (buf: Buffer, send: (d: string | Buffer) => void) => Omit<CheckResult, "latency"> | null, hello?: string | Buffer): Promise<CheckResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    let buf = Buffer.alloc(0), done = false;
    const s: net.Socket = secure ? tls.connect({ host, port, servername: net.isIP(host) ? undefined : host }) : net.connect({ host, port });
    const fin = (r: CheckResult) => { if (!done) { done = true; clearTimeout(timer); s.destroy(); resolve(r); } };
    const timer = setTimeout(() => fin(fail(`Timeout after ${timeoutMs}ms`)), timeoutMs);
    const send = (d: string | Buffer) => { if (typeof d === "string") s.write(d); else s.write(new Uint8Array(d)); };
    if (hello) s.once(secure ? "secureConnect" : "connect", () => send(hello));
    s.on("data", (d) => {
      buf = Buffer.concat([buf, Buffer.from(d)]);
      if (buf.length > 1_000_000) return fin(fail("Response too large"));
      try { const r = step(buf, send); if (r) fin({ ...r, latency: Date.now() - start }); } catch (e) { fin(fail(msg(e))); }
    });
    s.once("error", (e) => fin(fail(e.message)));
    s.once("close", () => fin(fail("Connection closed")));
  });
}

export function smtpCheck(i: CheckInput) {
  const port = i.port ?? 25;
  let greeted = false, from = 0;
  return talk(i.target, port, i.timeoutMs, port === 465, (buf, send) => {
    const text = buf.toString().slice(from);
    const last = /^(\d{3}) .*\r?\n/m.exec(text);
    if (!last) return null;
    if (!greeted) {
      if (last[1] !== "220") return { up: false, error: `SMTP greeting ${last[1]}` };
      greeted = true; from = buf.toString().length; send("EHLO bloume-uptime\r\n"); return null;
    }
    send("QUIT\r\n");
    return last[1] === "250" ? { up: true } : { up: false, error: `SMTP EHLO ${last[1]}` };
  });
}

export function imapCheck(i: CheckInput) {
  const port = i.port ?? 143;
  return talk(i.target, port, i.timeoutMs, port === 993, (buf) => {
    const line = /^(.*)\r?\n/.exec(buf.toString());
    if (!line) return null;
    return /^\* (OK|PREAUTH)/i.test(line[1]) ? { up: true } : { up: false, error: `IMAP greeting: ${line[1].slice(0, 100)}` };
  });
}

/** Commands that only read: a monitor must never change the data it watches. */
const REDIS_SAFE = ["PING", "GET", "EXISTS", "LLEN", "DBSIZE", "TTL", "HGET", "SCARD", "ZCARD", "INFO"];
const resp = (args: string[]) => `*${args.length}\r\n` + args.map((a) => `$${Buffer.byteLength(a)}\r\n${a}\r\n`).join("");
export function redisCheck(i: CheckInput) {
  const args = (i.body.trim() || "PING").split(/\s+/);
  if (!REDIS_SAFE.includes(args[0].toUpperCase())) return Promise.resolve(fail("Only read-only Redis commands are allowed"));
  const colon = (i.basicAuth ?? "").indexOf(":");
  const auth = i.basicAuth ? (colon > 0 ? ["AUTH", i.basicAuth.slice(0, colon), i.basicAuth.slice(colon + 1)] : ["AUTH", i.basicAuth.replace(/^:/, "")]) : null;
  let authed = !auth, from = 0;
  return talk(i.target, i.port ?? 6379, i.timeoutMs, false, (buf, send) => {
    const text = buf.toString().slice(from);
    if (!text.includes("\r\n")) return null;
    if (!authed) {
      if (!text.startsWith("+OK")) return { up: false, error: "Redis authentication failed" };
      authed = true; from = buf.toString().length; send(resp(args)); return null;
    }
    if (text.startsWith("-")) return { up: false, error: `Redis: ${text.slice(1).split("\r\n")[0].slice(0, 150)}` };
    if (text.startsWith("$")) {
      const size = Number(text.slice(1, text.indexOf("\r\n")));
      if (size >= 0 && Buffer.byteLength(text) < text.indexOf("\r\n") + 2 + size) return null;
      if (size < 0) return { up: false, error: "Redis: key not found" };
    }
    return i.keyword && !text.includes(i.keyword) ? { up: false, error: `Keyword "${i.keyword}" not found` } : { up: true };
  }, resp(auth ?? args));
}

/** Runs the query in a read-only transaction and compares the first value of the first row. */
export async function postgresCheck(i: CheckInput): Promise<CheckResult> {
  const [user, ...pass] = (i.basicAuth || "postgres:").split(":");
  const client = new PgClient({ host: i.target, port: i.port ?? 5432, user, password: pass.join(":"), database: i.jsonPath || "postgres", connectionTimeoutMillis: i.timeoutMs, query_timeout: i.timeoutMs });
  client.on("error", () => {});
  const start = Date.now();
  try {
    await client.connect();
    await client.query("BEGIN READ ONLY");
    // the extended protocol accepts a single statement, so the query cannot end the transaction itself
    const r = await client.query({ text: i.body.trim() || "SELECT 1", values: [], queryMode: "extended" } as { text: string; values: unknown[] });
    const first = r.rows[0] ? String(Object.values(r.rows[0] as Record<string, unknown>)[0]) : undefined;
    const latency = Date.now() - start;
    if (i.jsonExpected && first !== i.jsonExpected) return fail(`Query returned "${(first ?? "nothing").slice(0, 80)}", expected "${i.jsonExpected}"`, latency);
    return { up: true, latency };
  } catch (e) { return fail(msg(e)); } finally { await client.end().catch(() => {}); }
}

function udpExchange(host: string, port: number, timeoutMs: number, payload: Buffer, step: (d: Buffer, send: (b: Buffer) => void) => Omit<CheckResult, "latency"> | null): Promise<CheckResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    const s = dgram.createSocket(net.isIPv6(host) ? "udp6" : "udp4");
    let done = false;
    const fin = (r: CheckResult) => { if (!done) { done = true; clearTimeout(timer); s.close(); resolve(r); } };
    const timer = setTimeout(() => fin(fail(`No reply after ${timeoutMs}ms`)), timeoutMs);
    const send = (b: Buffer) => s.send(b, port, host, (e) => { if (e) fin(fail(e.message)); });
    s.on("error", (e) => fin(fail(e.message)));
    s.on("message", (d) => { try { const r = step(d, send); if (r) fin({ ...r, latency: Date.now() - start }); } catch { fin(fail("Unreadable reply")); } });
    send(payload);
  });
}

export function udpCheck(i: CheckInput) {
  if (!i.port) return Promise.resolve(fail("Port required"));
  return udpExchange(i.target, i.port, i.timeoutMs, Buffer.from(i.body || "ping"), (d) => (i.keyword && !d.toString().includes(i.keyword) ? { up: false, error: `Keyword "${i.keyword}" not found` } : { up: true }));
}

/** Source engine A2S_INFO, including the challenge step introduced in 2020. */
export function sourceCheck(i: CheckInput) {
  const query = Buffer.concat([Buffer.from([0xff, 0xff, 0xff, 0xff, 0x54]), Buffer.from("Source Engine Query\0")]);
  return udpExchange(i.target, i.port ?? 27015, i.timeoutMs, query, (d, send) => {
    if (d[4] === 0x41) { send(Buffer.concat([query, d.subarray(5, 9)])); return null; }
    if (d[4] !== 0x49) return { up: false, error: "Unexpected reply from server" };
    let at = 6;
    const str = () => { const end = d.indexOf(0, at); const s = d.toString("utf8", at, end); at = end + 1; return s; };
    str(); const map = str(); str(); str();
    at += 2; // app id
    return { up: true, info: `${d[at]}/${d[at + 1]} players · ${map}` };
  });
}

const varint = (n: number) => { const out: number[] = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n); return Buffer.from(out); };
function readVarint(b: Buffer, at: number): [number, number] | null {
  let n = 0;
  for (let i = 0; i < 5; i++) {
    if (at + i >= b.length) return null;
    n |= (b[at + i] & 0x7f) << (7 * i);
    if (!(b[at + i] & 0x80)) return [n >>> 0, at + i + 1];
  }
  throw new Error("Invalid reply");
}
const packet = (...parts: Buffer[]) => { const body = Buffer.concat(parts); return Buffer.concat([varint(body.length), body]); };
/** Minecraft (Java) server list ping: player count and version. */
export function minecraftCheck(i: CheckInput) {
  const port = i.port ?? 25565, host = Buffer.from(i.target), p = Buffer.alloc(2);
  p.writeUInt16BE(port);
  const hello = Buffer.concat([packet(varint(0), varint(767), varint(host.length), host, p, varint(1)), packet(varint(0))]);
  return talk(i.target, port, i.timeoutMs, false, (buf) => {
    const len = readVarint(buf, 0);
    if (!len || buf.length < len[1] + len[0]) return null;
    const id = readVarint(buf, len[1]), size = id && readVarint(buf, id[1]);
    if (!size) return { up: false, error: "Invalid reply" };
    const j = JSON.parse(buf.toString("utf8", size[1], size[1] + size[0])) as { players?: { online?: number; max?: number }; version?: { name?: string } };
    return { up: true, info: `${j.players?.online ?? "?"}/${j.players?.max ?? "?"} players · ${String(j.version?.name ?? "").slice(0, 40)}` };
  }, hello);
}

export function websocketCheck(i: CheckInput): Promise<CheckResult> {
  if (!/^wss?:\/\//i.test(i.target)) return Promise.resolve(fail("URL must be ws(s)"));
  return new Promise((resolve) => {
    const start = Date.now();
    let ws: WebSocket, done = false;
    const fin = (r: CheckResult) => { if (!done) { done = true; clearTimeout(timer); try { ws?.close(); } catch {} resolve(r); } };
    const timer = setTimeout(() => fin(fail(`Timeout after ${i.timeoutMs}ms`)), i.timeoutMs);
    try { ws = new WebSocket(i.target); } catch (e) { return fin(fail(msg(e))); }
    ws.addEventListener("open", () => {
      if (i.body) ws.send(i.body);
      if (!i.keyword) fin({ up: true, latency: Date.now() - start });
    });
    ws.addEventListener("message", (e) => { if (i.keyword && String(e.data).includes(i.keyword)) fin({ up: true, latency: Date.now() - start }); });
    ws.addEventListener("error", () => fin(fail("WebSocket connection failed")));
    ws.addEventListener("close", () => fin(fail("Connection closed")));
  });
}

/** Standard gRPC health protocol (grpc.health.v1.Health/Check), without generated code. */
export function grpcCheck(i: CheckInput): Promise<CheckResult> {
  if (!i.port) return Promise.resolve(fail("Port required"));
  return new Promise((resolve) => {
    const start = Date.now();
    const session = http2.connect(`${i.port === 443 ? "https" : "http"}://${net.isIPv6(i.target) ? `[${i.target}]` : i.target}:${i.port}`);
    let done = false;
    const fin = (r: CheckResult) => { if (!done) { done = true; clearTimeout(timer); session.destroy(); resolve(r); } };
    const timer = setTimeout(() => fin(fail(`Timeout after ${i.timeoutMs}ms`)), i.timeoutMs);
    session.on("error", (e) => fin(fail(e.message)));
    const service = Buffer.from(i.keyword);
    const message = service.length ? Buffer.concat([Buffer.from([0x0a]), varint(service.length), service]) : Buffer.alloc(0);
    const frame = Buffer.alloc(5);
    frame.writeUInt32BE(message.length, 1);
    const req = session.request({ ":method": "POST", ":path": "/grpc.health.v1.Health/Check", "content-type": "application/grpc", te: "trailers" });
    const chunks: Buffer[] = [];
    let status = "";
    req.on("response", (h) => { if (h["grpc-status"] !== undefined) status = String(h["grpc-status"]); });
    req.on("trailers", (h) => { status = String(h["grpc-status"] ?? status); });
    req.on("data", (d: Buffer) => chunks.push(d));
    req.on("error", (e) => fin(fail(e.message)));
    req.on("end", () => {
      const body = Buffer.concat(chunks).subarray(5);
      if (status !== "0") return fin(fail(`gRPC status ${status || "missing"}`, Date.now() - start));
      // field 1 (status): 1 means SERVING
      fin(body[0] === 0x08 && body[1] === 1 ? { up: true, latency: Date.now() - start } : fail("Service is not serving", Date.now() - start));
    });
    req.end(Buffer.concat([frame, message]));
  });
}

/** Container state through the Docker socket (mount it read-only, or set DOCKER_SOCKET). */
export function dockerCheck(i: CheckInput): Promise<CheckResult> {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(i.target)) return Promise.resolve(fail("Invalid container name"));
  const socketPath = process.env.DOCKER_SOCKET || (process.platform === "win32" ? "//./pipe/docker_engine" : "/var/run/docker.sock");
  return new Promise((resolve) => {
    const start = Date.now();
    const req = http.get({ socketPath, path: `/containers/${i.target}/json`, headers: { host: "docker" }, timeout: i.timeoutMs }, (res) => {
      let body = "";
      res.on("data", (d) => { body += d; });
      res.on("end", () => {
        const latency = Date.now() - start;
        if (res.statusCode !== 200) return resolve(fail(res.statusCode === 404 ? "Container not found" : `Docker HTTP ${res.statusCode}`, latency));
        try {
          const s = (JSON.parse(body) as { State?: { Running?: boolean; Status?: string; Health?: { Status?: string } } }).State ?? {};
          if (!s.Running) return resolve(fail(`Container is ${s.Status ?? "stopped"}`, latency));
          if (s.Health?.Status === "unhealthy") return resolve(fail("Container is unhealthy", latency));
          resolve({ up: true, latency, info: s.Health?.Status });
        } catch { resolve(fail("Unreadable Docker reply", latency)); }
      });
    });
    req.on("timeout", () => req.destroy(new Error(`Timeout after ${i.timeoutMs}ms`)));
    req.on("error", (e) => resolve(fail(`Docker: ${e.message}`)));
  });
}

export const PROTOCOL_CHECKS: Record<string, (i: CheckInput) => Promise<CheckResult>> = {
  smtp: smtpCheck, imap: imapCheck, redis: redisCheck, postgres: postgresCheck, udp: udpCheck, source: sourceCheck,
  minecraft: minecraftCheck, websocket: websocketCheck, grpc: grpcCheck, docker: dockerCheck,
};
