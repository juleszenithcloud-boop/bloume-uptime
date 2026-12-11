import crypto from "node:crypto";
import { and, eq, gte } from "drizzle-orm";
import { db, probes, probeResults, monitors } from "@/db";
import { sha256 } from "./utils";
import { getSetting } from "./settings";

export const HUB = "hub";
type Monitor = typeof monitors.$inferSelect;

const coord = (v: unknown, max: number) => { const n = typeof v === "number" ? v : v === "" || v == null ? NaN : Number(v); return Number.isFinite(n) && Math.abs(n) <= max ? n : null; };
export function createProbe(name: string, region: string, lat?: unknown, lon?: unknown) {
  const token = "bu_probe_" + crypto.randomBytes(24).toString("base64url");
  const row = db.insert(probes).values({ name: name.trim().slice(0, 40), region: region.trim().slice(0, 40), lat: coord(lat, 90), lon: coord(lon, 180), tokenHash: sha256(token) }).returning().get();
  return { probe: row, token };
}
export function authProbe(header: string | null) {
  const t = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!t.startsWith("bu_probe_")) return null;
  const p = db.select().from(probes).where(eq(probes.tokenHash, sha256(t))).get();
  if (p) db.update(probes).set({ lastSeen: Date.now() }).where(eq(probes.id, p.id)).run();
  return p ?? null;
}

/** Checks a remote probe may run. Credentials (headers, basic auth, bodies) are never shared with probes. */
export function jobsForProbes() {
  return db.select().from(monitors).where(and(eq(monitors.multi, true), eq(monitors.paused, false))).all()
    .filter((m) => ["http", "tcp", "ping", "dns"].includes(m.type))
    .map((m) => ({ id: m.id, type: m.type, target: m.target, port: m.port, method: m.type === "http" || m.type === "dns" ? m.method : undefined, expectedStatus: m.expectedStatus, keyword: m.keyword, badKeyword: m.badKeyword,
      jsonPath: m.jsonPath, jsonExpected: m.jsonExpected, timeoutMs: m.timeoutMs, insecure: m.insecure, followRedirects: m.followRedirects, intervalSec: m.intervalSec }));
}

export function saveLocation(monitorId: string, probeId: string, r: { up: boolean; latency: number | null; error?: string | null }, now = Date.now()) {
  db.insert(probeResults).values({ monitorId, probeId, ts: now, up: r.up, latency: r.latency, error: r.error ?? null })
    .onConflictDoUpdate({ target: [probeResults.monitorId, probeResults.probeId], set: { ts: now, up: r.up, latency: r.latency, error: r.error ?? null } }).run();
}

export function locationInfo(probeId: string): { name: string; lat: number | null; lon: number | null } {
  if (probeId === HUB) { const la = coord(getSetting("hubLat"), 90), lo = coord(getSetting("hubLon"), 180); return { name: getSetting("hubRegion") || "Primary", lat: la, lon: lo }; }
  const p = db.select().from(probes).where(eq(probes.id, probeId)).get();
  return p ? { name: p.region || p.name, lat: p.lat, lon: p.lon } : { name: "?", lat: null, lon: null };
}
export function locationName(probeId: string) {
  if (probeId === HUB) return getSetting("hubRegion") || "Primary";
  const p = db.select().from(probes).where(eq(probes.id, probeId)).get();
  return p ? p.region || p.name : "?";
}

/** Majority vote across fresh locations: DOWN only when most locations fail; a minority failing is "partial" (degraded). */
export function quorum(monitorId: string, intervalSec: number, now = Date.now()) {
  const rows = db.select().from(probeResults).where(and(eq(probeResults.monitorId, monitorId), gte(probeResults.ts, now - Math.max(intervalSec * 3000, 180000)))).all();
  const n = rows.length;
  const down = rows.filter((r) => !r.up);
  if (n <= 1) return { up: rows[0]?.up ?? true, partial: false, locations: n, failing: down.length, error: rows[0]?.error ?? null };
  const majorityDown = down.length * 2 > n;
  const names = down.map((r) => locationName(r.probeId)).join(", ");
  return { up: !majorityDown, partial: !majorityDown && down.length > 0, locations: n, failing: down.length,
    error: majorityDown ? `${down[0].error ?? "Check failed"} (${down.length}/${n} locations: ${names})` : down.length ? `Failing from ${names}` : null };
}

export function regionsFor(monitorId: string, intervalSec: number, now = Date.now()) {
  return db.select().from(probeResults).where(and(eq(probeResults.monitorId, monitorId), gte(probeResults.ts, now - Math.max(intervalSec * 3000, 180000)))).all()
    .map((r) => { const i = locationInfo(r.probeId); return { name: i.name, up: r.up, latency: r.latency, lat: i.lat, lon: i.lon }; }).sort((a, b) => a.name.localeCompare(b.name));
}
export type MonitorRow = Monitor;
