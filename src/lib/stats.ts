import { normalizeStyle } from "./page-style";
import { normalizeOptions } from "./page-options";
import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import { db, checks, dailyStats, monitors, incidents, incidentUpdates, statusPages, statusGroups, statusGroupMonitors } from "@/db";
import { dayKey, fillDays, pct } from "./utils";
import { regionsFor } from "./probes";
import { allWindows, inMaintenance, windowActive, windowCovers } from "./maintenance";
import { nextOccurrence } from "./recurrence";
import { parseIds } from "./incident-tools";

const DAY = 86400000;

export async function uptimeFor(monitorId: string, days: number) {
  const since = dayKey(Date.now() - (days - 1) * DAY);
  const rows = await db.select().from(dailyStats).where(and(eq(dailyStats.monitorId, monitorId), gte(dailyStats.day, since)));
  return pct(rows.reduce((a, r) => a + r.up, 0), rows.reduce((a, r) => a + r.total, 0));
}

export async function dailyBars(monitorIds: string[], days = 90) {
  const out: Record<string, ReturnType<typeof fillDays>> = {};
  if (!monitorIds.length) return out;
  const since = dayKey(Date.now() - (days - 1) * DAY);
  const rows = await db.select().from(dailyStats).where(and(inArray(dailyStats.monitorId, monitorIds), gte(dailyStats.day, since)));
  for (const id of monitorIds) out[id] = fillDays(rows.filter((r) => r.monitorId === id), days);
  return out;
}

export async function latencySeries(monitorId: string, hours: number, maxPoints = 120) {
  const rows = await db.select({ ts: checks.ts, latency: checks.latency, up: checks.up }).from(checks)
    .where(and(eq(checks.monitorId, monitorId), gte(checks.ts, Date.now() - hours * 3600000))).orderBy(asc(checks.ts));
  const step = Math.max(1, Math.ceil(rows.length / maxPoints));
  const out: { ts: number; latency: number | null; up: boolean }[] = [];
  for (let i = 0; i < rows.length; i += step) {
    const chunk = rows.slice(i, i + step);
    const lat = chunk.filter((c) => c.latency != null).map((c) => c.latency as number);
    out.push({ ts: chunk[0].ts, latency: lat.length ? Math.round(lat.reduce((a, b) => a + b, 0) / lat.length) : null, up: chunk.every((c) => c.up) });
  }
  return out;
}

export async function recentErrors(monitorId: string, limit = 20) {
  return db.select().from(checks).where(and(eq(checks.monitorId, monitorId), eq(checks.up, false))).orderBy(desc(checks.ts)).limit(limit);
}

export async function incidentsWithUpdates(since?: number) {
  const rows = await db.select().from(incidents).orderBy(desc(incidents.createdAt));
  const filtered = since ? rows.filter((r) => !r.resolvedAt || r.createdAt >= since || r.resolvedAt >= since) : rows;
  const ups = filtered.length ? await db.select().from(incidentUpdates).where(inArray(incidentUpdates.incidentId, filtered.map((r) => r.id))).orderBy(desc(incidentUpdates.createdAt)) : [];
  return filtered.map((i) => ({ ...i, updates: ups.filter((u) => u.incidentId === i.id) }));
}

/** Incidents shown on a page. Only monitors that the page already shows are named. */
export async function incidentsForPage(pageId: string, mons: { id: string; name: string }[], since?: number) {
  const names = new Map(mons.map((m) => [m.id, m.name]));
  return (await incidentsWithUpdates(since)).filter((i) => !i.pageId || i.pageId === pageId).map(({ monitorIds, ...i }) => ({
    ...i, affected: [...new Set([...parseIds(monitorIds), ...(i.monitorId ? [i.monitorId] : [])])].map((x) => names.get(x)).filter((x): x is string => !!x),
  }));
}

/** The page and the monitors it lists, for the history and incident pages. */
export async function pageWithMonitors(slug: string) {
  const [page] = await db.select().from(statusPages).where(eq(statusPages.slug, slug));
  if (!page) return null;
  const groups = await db.select().from(statusGroups).where(eq(statusGroups.pageId, page.id));
  const links = groups.length ? await db.select().from(statusGroupMonitors).where(inArray(statusGroupMonitors.groupId, groups.map((g) => g.id))) : [];
  const mons = links.length ? await db.select({ id: monitors.id, name: monitors.name }).from(monitors).where(inArray(monitors.id, links.map((l) => l.monitorId))) : [];
  return { page, monitors: mons };
}

export type Overall = "operational" | "degraded" | "outage" | "maintenance";

export async function getStatusPageData(slug: string) {
  const [page] = await db.select().from(statusPages).where(eq(statusPages.slug, slug));
  if (!page) return null;
  const groups = await db.select().from(statusGroups).where(eq(statusGroups.pageId, page.id)).orderBy(asc(statusGroups.position));
  const links = groups.length ? await db.select().from(statusGroupMonitors).where(inArray(statusGroupMonitors.groupId, groups.map((g) => g.id))).orderBy(asc(statusGroupMonitors.position)) : [];
  const ids = [...new Set(links.map((l) => l.monitorId))];
  const mons = ids.length ? await db.select().from(monitors).where(inArray(monitors.id, ids)) : [];
  const windows = await allWindows();
  const options = normalizeOptions(page.options);
  const bars = await dailyBars(ids, 90);
  const monData = new Map<string, unknown>();
  for (const m of mons) {
    const b = bars[m.id];
    const t = b.reduce((a, d) => a + d.total, 0);
    const spark = options.showLatency ? await latencySeries(m.id, 24, 40) : [];
    const avg = options.showLatency && options.showAvgLatency ? (await latencyStats(m.id, 24))?.avg ?? null : null;
    monData.set(m.id, { id: m.id, name: m.name, status: m.paused ? "paused" : inMaintenance(m, windows) ? "maintenance" : m.status, uptime90: options.showUptime ? pct(b.reduce((a, d) => a + d.up, 0), t) : null, bars: options.showBars ? b : [], spark, avgLatency: avg,
      regions: m.multi ? (await regionsFor(m.id, m.intervalSec)).map((r) => (options.showLatency ? r : { ...r, latency: null })) : [] });
  }
  const mine = await incidentsForPage(page.id, mons, Date.now() - 14 * DAY);
  const active = mine.filter((i) => !i.resolvedAt);
  const inMaint = (m: (typeof mons)[number]) => inMaintenance(m, windows);
  const statuses = mons.filter((m) => !m.paused && !inMaint(m)).map((m) => m.status);
  let overall: Overall = "operational";
  if (statuses.includes("down")) overall = statuses.every((s) => s === "down") ? "outage" : "degraded";
  if (active.some((i) => i.impact === "critical" || i.impact === "major")) overall = overall === "operational" ? "degraded" : overall;
  if (active.some((i) => i.impact === "critical")) overall = "outage";
  if (overall === "operational" && (active.some((i) => i.impact === "maintenance") || mons.some(inMaint))) overall = "maintenance";
  return {
    page: { options, slug: page.slug, title: page.title, description: page.description, logoUrl: page.logoUrl, footer: page.footer, customCss: page.customCss, style: normalizeStyle(page.style), theme: page.theme, layout: page.layout, accent: page.accent },
    overall,
    locations: (() => {
      const m = new Map<string, { name: string; lat: number; lon: number; up: boolean; latency: number | null }>();
      for (const md of monData.values()) for (const r of (md as { regions?: { name: string; up: boolean; latency: number | null; lat: number | null; lon: number | null }[] }).regions ?? []) {
        if (r.lat == null || r.lon == null) continue;
        const cur = m.get(r.name);
        m.set(r.name, { name: r.name, lat: r.lat, lon: r.lon, up: (cur?.up ?? true) && r.up, latency: cur?.latency != null && r.latency != null ? Math.round((cur.latency + r.latency) / 2) : r.latency ?? cur?.latency ?? null });
      }
      return [...m.values()];
    })(),
    groups: groups.map((g) => ({ id: g.id, name: g.name, monitors: links.filter((l) => l.groupId === g.id).map((l) => monData.get(l.monitorId)).filter(Boolean) })),
    maintenances: windows.filter((w) => mons.some((m) => windowCovers(w, m.id)))
      .flatMap((w) => { const o = nextOccurrence(w); return o && o.startsAt < Date.now() + 14 * DAY ? [{ id: w.id, title: w.title, startsAt: o.startsAt, endsAt: o.endsAt, recurrence: w.recurrence, active: windowActive(w) }] : []; })
      .sort((a, b) => a.startsAt - b.startsAt),
    activeIncidents: active, incidents: mine, generatedAt: Date.now(),
  };
}

export async function latencyStats(monitorId: string, hours: number) {
  const rows = await db.select({ l: checks.latency }).from(checks).where(and(eq(checks.monitorId, monitorId), gte(checks.ts, Date.now() - hours * 3600000)));
  const v = rows.map((r) => r.l).filter((x): x is number => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  return { avg: Math.round(v.reduce((a, b) => a + b, 0) / v.length), min: v[0], max: v[v.length - 1], p95: v[Math.min(v.length - 1, Math.floor(v.length * 0.95))], checks: rows.length };
}
