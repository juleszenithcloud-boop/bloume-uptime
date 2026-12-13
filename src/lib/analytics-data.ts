import { and, asc, gte, lte, sql } from "drizzle-orm";
import { db, checks, dailyStats, events, monitors, sqlRows } from "@/db";
import { errorBudget, outages, reliability, trend } from "./analytics";
import { getSetting, setSetting } from "./settings";
import { dayKey, pct } from "./utils";

const DAY = 86400000;
export const DEFAULT_SLO = 99.9;
export function objectives(): { default: number; monitors: Record<string, number> } {
  try {
    const o = JSON.parse(getSetting("slo")) as { default?: number; monitors?: Record<string, number> };
    return { default: o.default ?? DEFAULT_SLO, monitors: o.monitors ?? {} };
  } catch { return { default: DEFAULT_SLO, monitors: {} }; }
}
const valid = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n >= 50 && n <= 100 ? Math.round(n * 1000) / 1000 : null; };
/** Set the objective of one monitor, or the default one; an empty value goes back to the default. */
export function setObjective(monitorId: string | null, value: unknown) {
  const o = objectives(), n = valid(value);
  if (!monitorId) o.default = n ?? DEFAULT_SLO;
  else if (n === null) delete o.monitors[monitorId];
  else o.monitors[monitorId] = n;
  setSetting("slo", JSON.stringify(o));
  return o;
}

/** Whole days between `from` and `to` (YYYY-MM-DD, inclusive), 30 by default, at most 366. */
export function period(from: string | null, to: string | null, now = Date.now()) {
  const day = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + "T00:00:00Z") : NaN);
  const today = day(dayKey(now));
  const end = Math.min(today, Number.isNaN(day(to)) ? today : day(to));
  let start = Number.isNaN(day(from)) ? end - 29 * DAY : day(from);
  start = Math.max(end - 365 * DAY, Math.min(start, end));
  return { from: dayKey(start), to: dayKey(end), start, end: Math.min(now, end + DAY) };
}

export async function analytics(p: ReturnType<typeof period>) {
  const mons = await db.select().from(monitors);
  const stats = await db.select().from(dailyStats).where(and(gte(dailyStats.day, p.from), lte(dailyStats.day, p.to))).orderBy(asc(dailyStats.day));
  // all changes up to the end: an outage that started before the period still counts inside it
  const changes = await db.select({ monitorId: events.monitorId, ts: events.ts, status: events.status }).from(events).where(lte(events.ts, p.end)).orderBy(asc(events.ts), asc(events.id));
  const days: string[] = [];
  for (let t = p.start; dayKey(t) <= p.to; t += DAY) days.push(dayKey(t));
  const slo = objectives();
  const rows = mons.map((m) => {
    const mine = stats.filter((s) => s.monitorId === m.id);
    const total = mine.reduce((a, s) => a + s.total, 0), up = mine.reduce((a, s) => a + s.up, 0);
    const byDay = new Map(mine.map((s) => [s.day, s.up ? Math.round(s.latSum / s.up) : null]));
    const latency = days.map((d) => byDay.get(d) ?? null);
    const known = mine.reduce((a, s) => a + s.latSum, 0);
    const start = Math.max(p.start, m.createdAt);
    const target = slo.monitors[m.id] ?? slo.default;
    return {
      id: m.id, name: m.name, checks: total, uptime: pct(up, total), avgLatency: up ? Math.round(known / up) : null, latency, trend: trend(latency),
      ...reliability(outages(changes.filter((e) => e.monitorId === m.id), start, p.end), start, p.end),
      slo: target, ownSlo: slo.monitors[m.id] ?? null, budget: errorBudget(total, total - up, target),
    };
  });
  // least stable first
  rows.sort((a, b) => (a.uptime ?? 101) - (b.uptime ?? 101) || b.count - a.count || a.name.localeCompare(b.name));
  return { from: p.from, to: p.to, days, defaultSlo: slo.default, rows };
}

export async function hourlyChecks(p: ReturnType<typeof period>, monitorId: string | null) {
  const only = monitorId ? sql`AND ${checks.monitorId} = ${monitorId}` : sql``;
  const rows = await sqlRows<{ hour: number | string; total: number | string; failed: number | string }>(
    sql`SELECT ${checks.ts} / 3600000 AS hour, COUNT(*) AS total, SUM(CASE WHEN ${checks.up} THEN 0 ELSE 1 END) AS failed FROM ${checks} WHERE ${checks.ts} >= ${p.start} AND ${checks.ts} <= ${p.end} ${only} GROUP BY 1`);
  return rows.map((r) => ({ hour: Number(r.hour), total: Number(r.total), failed: Number(r.failed) }));
}
