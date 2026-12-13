import { parseHeaders } from "./utils";
import { parseFlow } from "./checks";

export const MONITOR_TYPES = ["http", "tcp", "ping", "push", "dns", "domain", "flow", "smtp", "imap", "udp", "websocket", "grpc", "postgres", "redis", "minecraft", "source", "docker"];

export function parseMonitorInput(b: Record<string, unknown>, partial = false) {
  const o: Record<string, unknown> = {};
  const str = (k: string) => { if (b[k] !== undefined) o[k] = String(b[k]).trim(); };
  const num = (k: string, lo: number, hi: number) => { if (b[k] !== undefined && b[k] !== null && b[k] !== "") o[k] = Math.min(hi, Math.max(lo, Math.round(Number(b[k])) || lo)); };
  str("parentId"); str("badKeyword"); str("basicAuth"); str("jsonPath"); str("jsonExpected");
  if (b.tags !== undefined) o.tags = String(b.tags).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean).slice(0, 8).join(",");
  for (const k of ["watchCert", "watchContent", "secHeaders"]) if (b[k] !== undefined) o[k] = Boolean(b[k]);
  if (b.insecure !== undefined) o.insecure = Boolean(b.insecure);
  if (b.followRedirects !== undefined) o.followRedirects = Boolean(b.followRedirects);
  num("failThreshold", 1, 10); num("slowMs", 0, 600000);
  str("name"); str("type"); str("target"); str("expectedStatus"); str("keyword");
  if (b.body !== undefined) o.body = String(b.body);
  if (b.method !== undefined) o.method = String(b.method).toUpperCase();
  if (b.headers !== undefined) {
    const h = typeof b.headers === "string" ? b.headers : JSON.stringify(b.headers);
    if (h.trim() && Object.keys(parseHeaders(h)).length === 0 && h.trim() !== "{}") throw new Error("Headers must be a JSON object");
    o.headers = JSON.stringify(parseHeaders(h));
  }
  if (b.port !== undefined) o.port = b.port === null || b.port === "" ? null : Math.min(65535, Math.max(1, Math.round(Number(b.port)) || 1));
  num("intervalSec", 10, 86400); num("timeoutMs", 1000, 60000); num("retries", 0, 5);
  if (b.maintenanceUntil !== undefined) o.maintenanceUntil = b.maintenanceUntil ? Number(b.maintenanceUntil) : null;
  if (b.multi !== undefined) o.multi = Boolean(b.multi);
  if (b.paused !== undefined) o.paused = Boolean(b.paused);
  if (!partial) {
    if (!o.name) throw new Error("Name is required");
    if (!MONITOR_TYPES.includes(String(o.type))) throw new Error("Invalid type");
    if (o.type === "flow") parseFlow(String(o.body ?? ""));
    else if (o.type !== "push" && !o.target) throw new Error("Target is required");
    if (o.type === "tcp" && !o.port) throw new Error("Port is required for TCP");
    if ((o.type === "udp" || o.type === "grpc") && !o.port) throw new Error("Port required");
    if (o.type === "http" && o.method && !["GET", "HEAD", "POST"].includes(String(o.method))) throw new Error("Invalid method");
  }
  return o;
}
