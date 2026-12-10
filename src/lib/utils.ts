import crypto from "node:crypto";


/** Match an HTTP status against a spec like "200", "200-299", "200,301,400-404". */
export function matchStatus(code: number, spec: string): boolean {
  const parts = spec.split(",").map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return code >= 200 && code < 300;
  return parts.some((p) => {
    const m = p.match(/^(\d{3})(?:\s*-\s*(\d{3}))?$/);
    if (!m) return false;
    const lo = Number(m[1]);
    const hi = m[2] ? Number(m[2]) : lo;
    return code >= lo && code <= hi;
  });
}

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("hex");
export const hmacSign = (secret: string, body: string) => crypto.createHmac("sha256", secret).update(body).digest("hex");

export function generateApiKey() {
  const raw = "bu_live_" + crypto.randomBytes(24).toString("base64url");
  return { raw, prefix: raw.slice(0, 12), hash: sha256(raw) };
}

export const dayKey = (ts: number) => new Date(ts).toISOString().slice(0, 10);

/** Uptime percentage rounded to 3 decimals, null if no data. */
export function pct(up: number, total: number): number | null {
  return total > 0 ? Math.round((up / total) * 100000) / 1000 : null;
}

export type DayStat = { day: string; total: number; up: number };
export type DayLevel = "up" | "degraded" | "down" | "none";
export function dayLevel(d?: { total: number; up: number }): DayLevel {
  if (!d || d.total === 0) return "none";
  const r = d.up / d.total;
  if (r >= 0.999) return "up";
  if (r >= 0.95) return "degraded";
  return "down";
}

/** Build a contiguous array of `days` entries ending today. */
export function fillDays(rows: DayStat[], days: number, now = Date.now()) {
  const map = new Map(rows.map((r) => [r.day, r]));
  const out: { day: string; total: number; up: number; level: DayLevel }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = dayKey(now - i * 86400000);
    const r = map.get(day);
    out.push({ day, total: r?.total ?? 0, up: r?.up ?? 0, level: dayLevel(r) });
  }
  return out;
}

export function slugify(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
}

export function parseHeaders(raw: string): Record<string, string> {
  try {
    const o = JSON.parse(raw || "{}");
    if (o && typeof o === "object" && !Array.isArray(o)) {
      return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]));
    }
  } catch {}
  return {};
}

export function fmtDuration(ms: number) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
}
