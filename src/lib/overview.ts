import { isNull } from "drizzle-orm";
import { db, monitors, incidents, dailyStats, events, alerts } from "@/db";
import { desc } from "drizzle-orm";
import { dayKey, pct } from "./utils";
import { allWindows, inMaintenance } from "./maintenance";
import { gte } from "drizzle-orm";

export async function getOverview() {
  const ms = await db.select().from(monitors);
  const windows = await allWindows();
  const maint = (m: (typeof ms)[number]) => inMaintenance(m, windows);
  const active = ms.filter((m) => !m.paused && !maint(m));
  const lat = active.filter((m) => m.lastLatency != null).map((m) => m.lastLatency as number);
  const rows = await db.select().from(dailyStats).where(gte(dailyStats.day, dayKey(Date.now() - 29 * 86400000)));
  const recent = (await db.select().from(events).orderBy(desc(events.ts)).limit(8)).filter((e) => ms.some((m) => m.id === e.monitorId));
  const openAlerts = (await db.select().from(alerts).where(isNull(alerts.resolvedAt))).filter((a) => ms.some((m) => m.id === a.monitorId));
  const open = await db.select().from(incidents).where(isNull(incidents.resolvedAt));
  return {
    uptime: pct(rows.reduce((a, r) => a + r.up, 0), rows.reduce((a, r) => a + r.total, 0)),
    up: active.filter((m) => m.status === "up" || m.status === "degraded").length,
    down: active.filter((m) => m.status === "down").length,
    paused: ms.length - active.length,
    avgLatency: lat.length ? Math.round(lat.reduce((a, b) => a + b, 0) / lat.length) : null,
    activeIncidents: open.length,
    alerts: openAlerts.map((a) => ({ id: a.id, monitor: ms.find((m) => m.id === a.monitorId)?.name ?? "?", monitorId: a.monitorId, startedAt: a.startedAt, ackedAt: a.ackedAt, ackedBy: a.ackedBy })),
    changes: recent.map((e) => ({ id: e.monitorId, name: ms.find((m) => m.id === e.monitorId)?.name ?? "?", status: e.status, at: e.ts, error: e.message })),
    monitors: ms.map((m) => ({ id: m.id, name: m.name, type: m.type, target: m.target, status: m.paused ? "paused" : maint(m) ? "maintenance" : m.status, lastLatency: m.lastLatency, lastCheckAt: m.lastCheckAt, lastError: m.lastError })),
  };
}
