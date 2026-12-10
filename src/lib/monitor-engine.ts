import { eq, lt } from "drizzle-orm";
import { and, isNull } from "drizzle-orm";
import { db, getSqlite, monitors, checks, dailyStats, events, auditLog, incidents, incidentUpdates } from "@/db";
import { getSetting } from "./settings";
import { notifyIncidentSubscribers } from "./subscribers";
import { runCheck, type CheckResult } from "./checks";
import { notifyAll, notifyEmailChannels } from "./notify";
import { slaRows } from "./reports";
import { setSetting } from "./settings";
import { geminiConfigured } from "./gemini";
import { polishDigest } from "./ai";
import { dayKey, fmtDuration } from "./utils";
import { allWindows, inMaintenance } from "./maintenance";

type Monitor = typeof monitors.$inferSelect;
const g = globalThis as unknown as { __buEngine?: { timer: NodeJS.Timeout; running: Set<string>; sslAlert: Map<string, number>; reminders: Map<string, number>; lastClean: number } };

export function recordResult(m: Monitor, r: CheckResult, now = Date.now()) {
  const prev = m.status;
  const wasUp = prev === "up" || prev === "degraded";
  let status: string;
  let failCount = 0;
  if (r.up) status = m.slowMs > 0 && r.latency != null && r.latency > m.slowMs ? "degraded" : "up";
  else { failCount = m.failCount + 1; status = wasUp && failCount < m.failThreshold ? prev : "down"; }
  getSqlite().transaction(() => {
    db.insert(checks).values({ monitorId: m.id, ts: now, up: r.up, latency: r.latency, code: r.code ?? null, error: r.error ?? null }).run();
    getSqlite().prepare(
      `INSERT INTO daily_stats (monitor_id, day, total, up, lat_sum) VALUES (?, ?, 1, ?, ?)
       ON CONFLICT(monitor_id, day) DO UPDATE SET total = total + 1, up = up + excluded.up, lat_sum = lat_sum + excluded.lat_sum`,
    ).run(m.id, dayKey(now), r.up ? 1 : 0, r.latency ?? 0);
    db.update(monitors).set({
      status, failCount, lastCheckAt: now, lastLatency: r.latency, lastError: r.error ?? null,
      sslExpiresAt: r.sslExpiresAt ?? m.sslExpiresAt, statusChangedAt: prev !== status ? now : m.statusChangedAt,
    }).where(eq(monitors.id, m.id)).run();
  })();
  if (prev !== status) handleTransition(m, r, status, now);
  const goesDown = status === "down" && prev !== "down", recovers = status !== "down" && prev === "down";
  if ((goesDown || recovers) && prev !== "pending") {
    g.__buEngine?.reminders.delete(m.id);
    void notifyAll({ kind: recovers ? "up" : "down", monitor: m.name, target: m.type === "push" ? "heartbeat" : m.target,
      message: recovers ? "Monitor is back up." : r.error ?? "Check failed", at: now });
  }
  const days = r.sslExpiresAt ? (r.sslExpiresAt - now) / 86400000 : null;
  const eng = g.__buEngine;
  if (days !== null && days < 14 && eng && (eng.sslAlert.get(m.id) ?? 0) < now - 86400000) {
    eng.sslAlert.set(m.id, now);
    void notifyAll({ kind: "ssl", monitor: m.name, target: m.target, message: `Certificate expires in ${Math.max(0, Math.floor(days))} day(s).`, at: now });
  }
}

/** Log the status change and (optionally) open/resolve an automatic incident. */
function handleTransition(m: Monitor, r: CheckResult, status: string, now: number) {
  db.insert(events).values({ monitorId: m.id, ts: now, status, message: r.error ?? (status === "down" ? null : "Recovered") }).run();
  if (getSetting("autoIncidents") !== "true") return;
  const open = db.select().from(incidents).where(and(eq(incidents.monitorId, m.id), eq(incidents.auto, true), isNull(incidents.resolvedAt))).get();
  if (status === "down" && !open) {
    const i = db.insert(incidents).values({ title: `${m.name} is experiencing issues`, impact: getSetting("autoIncidentImpact"), auto: true, monitorId: m.id }).returning().get();
    db.insert(incidentUpdates).values({ incidentId: i.id, status: "investigating", message: "Our monitoring detected a problem. We are investigating." }).run();
    void notifyIncidentSubscribers(i.id);
  } else if (status !== "down" && open) {
    db.update(incidents).set({ status: "resolved", resolvedAt: now }).where(eq(incidents.id, open.id)).run();
    db.insert(incidentUpdates).values({ incidentId: open.id, status: "resolved", message: "The service is operating normally again." }).run();
    void notifyIncidentSubscribers(open.id);
  }
}

const MAX_CONCURRENT = 25;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run a check with retries (anti false-positive) and persist the result. */
export async function checkMonitor(m: Monitor, persist = true): Promise<CheckResult> {
  let r = await runCheck(m);
  for (let i = 0; i < m.retries && !r.up; i++) {
    await sleep(Math.min(2000, m.timeoutMs));
    r = await runCheck(m);
  }
  if (persist) recordResult(m, r);
  return r;
}

export async function recordPush(m: Monitor, ok = true, msg?: string) {
  recordResult(m, { up: ok, latency: null, error: ok ? undefined : msg || "Heartbeat reported failure" });
}

async function tick() {
  const eng = g.__buEngine!;
  const now = Date.now();
  const all = db.select().from(monitors).all();
  const windows = allWindows();
  const repeat = Number(getSetting("repeatMinutes")) * 60000;
  for (const m of all) {
    if (m.paused || eng.running.has(m.id) || inMaintenance(m, windows, now)) continue;
    const due = !m.lastCheckAt || now - m.lastCheckAt >= m.intervalSec * 1000;
    if (repeat > 0 && m.status === "down") {
      const last = eng.reminders.get(m.id) ?? m.statusChangedAt ?? now;
      if (now - last >= repeat) {
        eng.reminders.set(m.id, now);
        void notifyAll({ kind: "down", monitor: m.name, target: m.type === "push" ? "heartbeat" : m.target, message: `Still down for ${fmtDuration(now - (m.statusChangedAt ?? now))}. ${m.lastError ?? ""}`.trim(), at: now });
      } else if (!eng.reminders.has(m.id)) eng.reminders.set(m.id, last);
    }
    if (m.type === "push") {
      // grace period: 1.5x interval from last heartbeat (or creation)
      const ref = m.lastCheckAt ?? m.createdAt;
      if (now - ref > m.intervalSec * 1500 && m.status !== "down") recordResult(m, { up: false, latency: null, error: "No heartbeat received" }, now);
      continue;
    }
    if (!due) continue;
    if (eng.running.size >= MAX_CONCURRENT) break; // checked again on the next tick
    eng.running.add(m.id);
    checkMonitor(m).catch((e) => console.error("[engine]", m.name, e)).finally(() => eng.running.delete(m.id));
  }
  if (now - eng.lastClean > 3600000) { eng.lastClean = now; cleanup(); }
  maybeSendDigest(now).catch(() => {});
}

export async function maybeSendDigest(now = Date.now()) {
  const d = new Date(now);
  const today = d.toISOString().slice(0, 10);
  if (getSetting("weeklyDigest") !== "true" || d.getUTCDay() !== 1 || d.getUTCHours() < 8 || getSetting("lastDigest") === today) return false;
  setSetting("lastDigest", today);
  const rows = await slaRows(dayKey(now - 7 * 86400000), dayKey(now));
  const lines = rows.map((r) => `${r.name}: ${r.uptime != null ? r.uptime.toFixed(2) + "%" : "n/a"} uptime, ${r.failed} failed checks${r.avgLatency != null ? `, ${r.avgLatency} ms avg` : ""}`);
  let intro = "";
  if (getSetting("aiEmails") === "true" && geminiConfigured() && lines.length) { try { intro = (await polishDigest(getSetting("aiLanguage"), lines)) + "\n\n"; } catch {} }
  await notifyEmailChannels({ kind: "digest", monitor: "Bloume Uptime", message: intro + (lines.join("\n") || "No monitors."), at: now });
  return true;
}

export function cleanup(days = Number(process.env.DATA_RETENTION_DAYS) || 90) {
  const cutoff = Date.now() - days * 86400000;
  db.delete(checks).where(lt(checks.ts, cutoff)).run();
  db.delete(dailyStats).where(lt(dailyStats.day, dayKey(cutoff))).run();
  db.delete(events).where(lt(events.ts, cutoff)).run();
  db.delete(auditLog).where(lt(auditLog.ts, cutoff)).run();
}

export function startEngine() {
  if (g.__buEngine) return;
  if (process.env.BU_DISABLE_ENGINE === "true") { console.log("[bloume-uptime] monitor engine disabled (BU_DISABLE_ENGINE=true)"); return; }
  g.__buEngine = { timer: setInterval(() => { tick().catch((e) => console.error("[engine] tick", e)); }, 5000), running: new Set(), sslAlert: new Map(), reminders: new Map(), lastClean: 0 };
  g.__buEngine.timer.unref?.();
  setTimeout(() => tick().catch(() => {}), 1500);
  console.log("[bloume-uptime] monitor engine started");
}
export function stopEngine() {
  if (g.__buEngine) { clearInterval(g.__buEngine.timer); g.__buEngine = undefined; }
}
