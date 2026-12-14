import { sql, eq, lt } from "drizzle-orm";
import { and, isNull } from "drizzle-orm";
import { db, transact, isPg, getSqlite, monitors, checks, dailyStats, events, auditLog, incidents, incidentUpdates, deliveries } from "@/db";
import { getSetting } from "./settings";
import { notifyIncidentSubscribers } from "./subscribers";
import { runCheck, type CheckResult } from "./checks";
import { emailAttachmentToChannels, notifyAll, notifyEmailChannels } from "./notify";
import { slaRows } from "./reports";
import { setSetting } from "./settings";
import { geminiConfigured } from "./gemini";
import { polishDigest } from "./ai";
import { explainOutage } from "./rootcause";
import { publishCheck } from "./bus";
import { acquireLeadership, releaseLeadership } from "./leader";
import { HUB, quorum, saveLocation } from "./probes";
import fs from "node:fs";
import path from "node:path";
import { slaPdf } from "./pdf";
import { s3Config, s3Put } from "./s3";
import { ackUrl, getPolicy, hasOpenAlert, openAlert, processEscalations, resolveAlerts } from "./escalation";
import { dayKey, fmtDuration } from "./utils";
import { allWindows, announceMaintenances, inMaintenance } from "./maintenance";

type Monitor = typeof monitors.$inferSelect;
const g = globalThis as unknown as { __buEngine?: { timer: NodeJS.Timeout; running: Set<string>; sslAlert: Map<string, number>; reminders: Map<string, number>; lastClean: number } };

export async function recordResult(m: Monitor, r: CheckResult, now = Date.now(), opts: { fromQuorum?: boolean; partial?: boolean } = {}) {
  const prev = m.status;
  let partial = !!opts.partial;
  if (m.multi && !opts.fromQuorum) {
    // multi-location monitor: this hub result is one vote; the effective status is decided by majority
    await saveLocation(m.id, HUB, r, now);
    const q = await quorum(m.id, m.intervalSec, now);
    partial = q.partial;
    r = { ...r, up: q.up, error: q.up ? (q.partial ? q.error ?? undefined : r.error) : q.error ?? r.error };
  }
  const wasUp = prev === "up" || prev === "degraded";
  let status: string;
  let failCount = 0;
  if (r.up) status = partial || (m.slowMs > 0 && r.latency != null && r.latency > m.slowMs) ? "degraded" : "up";
  else { failCount = m.failCount + 1; status = wasUp && failCount < m.failThreshold ? prev : "down"; }
  // certificate and content changes, against what was last seen
  const changes: string[] = [];
  if (m.watchCert && r.certPrint && m.certPrint && r.certPrint !== m.certPrint) changes.push("The TLS certificate changed.");
  if (m.watchContent && r.contentHash && m.contentHash && r.contentHash !== m.contentHash) changes.push("The page content changed.");
  await transact(async (db) => {
    if (!opts.fromQuorum) {
      await db.insert(checks).values({ monitorId: m.id, ts: now, up: r.up, latency: r.latency, code: r.code ?? null, error: r.error ?? null });
      const upN = r.up ? 1 : 0, lat = r.latency ?? 0;
      await db.insert(dailyStats).values({ monitorId: m.id, day: dayKey(now), total: 1, up: upN, latSum: lat })
        .onConflictDoUpdate({ target: [dailyStats.monitorId, dailyStats.day], set: { total: sql`${dailyStats.total} + 1`, up: sql`${dailyStats.up} + ${upN}`, latSum: sql`${dailyStats.latSum} + ${lat}` } });
    }
    await db.update(monitors).set({
      status, failCount, lastCheckAt: now, certPrint: r.certPrint ?? m.certPrint, contentHash: r.contentHash ?? m.contentHash, lastInfo: r.info ?? (opts.fromQuorum ? m.lastInfo : ""), lastLatency: r.latency, lastError: r.error ?? null,
      sslExpiresAt: r.sslExpiresAt ?? m.sslExpiresAt, statusChangedAt: prev !== status ? now : m.statusChangedAt,
    }).where(eq(monitors.id, m.id));
  });
  if (prev !== status) await handleTransition(m, r, status, now);
  publishCheck({ monitorId: m.id, status, latency: r.latency, ts: now });
  for (const message of changes) {
    await db.insert(events).values({ monitorId: m.id, ts: now, status, message });
    void notifyAll({ kind: "change", monitorId: m.id, monitor: m.name, target: m.target, message, at: now });
  }
  const goesDown = status === "down" && prev !== "down", recovers = status !== "down" && prev === "down";
  // nothing to say about a service whose dependency is already down, nor about its return if we kept quiet
  const muted = (goesDown && (await parentDown(m))) || (recovers && !!m.parentId && !(await hasOpenAlert(m.id)));
  const alert = goesDown && !muted ? await openAlert(m.id, now) : null;
  if ((goesDown || recovers) && prev !== "pending" && !muted) {
    g.__buEngine?.reminders.delete(m.id);
    if (recovers) await resolveAlerts(m.id, now);
    const base = { kind: (recovers ? "up" : "down") as "up" | "down", monitor: m.name, target: m.type === "push" ? "heartbeat" : m.target, message: recovers ? "Monitor is back up." : (r.error ?? "Check failed") + (alert && getPolicy().length ? `\nAcknowledge: ${ackUrl(alert.token)}` : ""), at: now, monitorId: m.id };
    if (goesDown && getSetting("aiRootCause") === "true" && geminiConfigured()) {
      // AI triage: wait a few seconds so the alert can include it; never block or fail the alert because of it
      void (async () => {
        let analysis = "";
        try { analysis = await Promise.race([explainOutage(m.id, getSetting("aiLanguage")), new Promise<string>((_, rej) => setTimeout(() => rej(new Error("timeout")), 12000))]); } catch {}
        if (analysis) await db.update(events).set({ analysis }).where(and(eq(events.monitorId, m.id), eq(events.ts, now), eq(events.status, "down")));
        await notifyAll({ ...base, message: analysis ? `${base.message}\n\n🤖 ${analysis}` : base.message });
      })();
    } else void notifyAll(base);
  }
  const slow = prev === "up" && status === "degraded" && m.slowMs > 0 && r.latency != null && r.latency > m.slowMs;
  if (slow && g.__buEngine && (g.__buEngine.sslAlert.get("slow:" + m.id) ?? 0) < now - 3600000) {
    g.__buEngine.sslAlert.set("slow:" + m.id, now); // at most one slowness alert per monitor and hour
    void notifyAll({ kind: "slow", monitorId: m.id, monitor: m.name, target: m.target, message: `Response took ${r.latency} ms (threshold ${m.slowMs} ms).`, at: now });
  }
  const days = r.sslExpiresAt ? (r.sslExpiresAt - now) / 86400000 : null;
  const eng = g.__buEngine;
  if (m.type !== "domain" && days !== null && days < 14 && eng && (eng.sslAlert.get(m.id) ?? 0) < now - 86400000) {
    eng.sslAlert.set(m.id, now);
    void notifyAll({ kind: "ssl", monitorId: m.id, monitor: m.name, target: m.target, message: `Certificate expires in ${Math.max(0, Math.floor(days))} day(s).`, at: now });
  }
}

export async function parentDown(m: Pick<Monitor, "parentId">) {
  if (!m.parentId) return false;
  const [p] = await db.select({ status: monitors.status, paused: monitors.paused }).from(monitors).where(eq(monitors.id, m.parentId));
  return !!p && !p.paused && p.status === "down";
}

/** Log the status change and (optionally) open/resolve an automatic incident. */
async function handleTransition(m: Monitor, r: CheckResult, status: string, now: number) {
  await db.insert(events).values({ monitorId: m.id, ts: now, status, message: r.error ?? (status === "down" ? null : "Recovered") });
  if (getSetting("autoIncidents") !== "true") return;
  const [open] = await db.select().from(incidents).where(and(eq(incidents.monitorId, m.id), eq(incidents.auto, true), isNull(incidents.resolvedAt)));
  if (status === "down" && !open) {
    const [i] = await db.insert(incidents).values({ title: `${m.name} is experiencing issues`, impact: getSetting("autoIncidentImpact"), auto: true, monitorId: m.id }).returning();
    await db.insert(incidentUpdates).values({ incidentId: i.id, status: "investigating", message: "Our monitoring detected a problem. We are investigating." });
    void notifyIncidentSubscribers(i.id);
  } else if (status !== "down" && open) {
    await db.update(incidents).set({ status: "resolved", resolvedAt: now }).where(eq(incidents.id, open.id));
    await db.insert(incidentUpdates).values({ incidentId: open.id, status: "resolved", message: "The service is operating normally again." });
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
  if (persist) await recordResult(m, r);
  return r;
}

export async function recordPush(m: Monitor, ok = true, msg?: string) {
  await recordResult(m, { up: ok, latency: null, error: ok ? undefined : msg || "Heartbeat reported failure" });
}

async function tick() {
  const eng = g.__buEngine!;
  const now = Date.now();
  if (!(await acquireLeadership(now))) return; // another instance runs the engine
  const all = await db.select().from(monitors);
  const windows = await allWindows();
  const repeat = Number(getSetting("repeatMinutes")) * 60000;
  for (const m of all) {
    if (m.paused || eng.running.has(m.id) || inMaintenance(m, windows, now)) continue;
    const due = !m.lastCheckAt || now - m.lastCheckAt >= m.intervalSec * 1000;
    if (repeat > 0 && m.status === "down") {
      const last = eng.reminders.get(m.id) ?? m.statusChangedAt ?? now;
      if (now - last >= repeat && !all.some((p) => p.id === m.parentId && p.status === "down")) {
        eng.reminders.set(m.id, now);
        void notifyAll({ kind: "down", monitor: m.name, target: m.type === "push" ? "heartbeat" : m.target, message: `Still down for ${fmtDuration(now - (m.statusChangedAt ?? now))}. ${m.lastError ?? ""}`.trim(), at: now, monitorId: m.id });
      } else if (!eng.reminders.has(m.id)) eng.reminders.set(m.id, last);
    }
    if (m.type === "push") {
      // grace period: 1.5x interval from last heartbeat (or creation)
      const ref = m.lastCheckAt ?? m.createdAt;
      if (now - ref > m.intervalSec * 1500 && m.status !== "down") await recordResult(m, { up: false, latency: null, error: "No heartbeat received" }, now);
      continue;
    }
    if (!due) continue;
    if (eng.running.size >= MAX_CONCURRENT) break; // checked again on the next tick
    eng.running.add(m.id);
    checkMonitor(m).catch((e) => console.error("[engine]", m.name, e)).finally(() => eng.running.delete(m.id));
  }
  if (now - eng.lastClean > 3600000) { eng.lastClean = now; cleanup().catch((e) => console.error("[cleanup]", e)); }
  announceMaintenances(windows, now).catch((e) => console.error("[maintenance]", e));
  maybeSendDigest(now).catch(() => {});
  maybeSendMonthlyReport(now).catch((e) => console.error("[report]", e));
  maybeBackup(now).catch((e) => console.error("[backup]", e));
  processEscalations(now).catch((e) => console.error("[escalation]", e));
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

export async function maybeSendMonthlyReport(now = Date.now()) {
  const d = new Date(now);
  const prev = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  if (getSetting("monthlyReport") !== "true" || d.getUTCDate() !== 1 || d.getUTCHours() < 8 || getSetting("lastMonthly") === prev) return false;
  setSetting("lastMonthly", prev);
  const pdf = await slaPdf(prev);
  await emailAttachmentToChannels(`Uptime report ${prev}`, `Attached: availability report for ${prev}.`, { filename: `uptime-report-${prev}.pdf`, content: pdf, contentType: "application/pdf" });
  return true;
}

/** Daily consistent copy of the SQLite DB in <data dir>/backups (keeps BACKUP_KEEP_DAYS, default 7). */
export async function maybeBackup(now = Date.now()) {
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "bloume-uptime.db");
  if (isPg || file === ":memory:" || process.env.AUTO_BACKUP === "false") return false; // PostgreSQL: use pg_dump / managed backups
  const today = dayKey(now);
  if (getSetting("lastBackup") === today) return false;
  setSetting("lastBackup", today);
  const dir = path.join(path.dirname(path.resolve(file)), "backups");
  fs.mkdirSync(dir, { recursive: true });
  await getSqlite().backup(path.join(dir, `bloume-${today}.db`));
  // the off-site copy is best effort: the local backup above is already done
  if (s3Config()) await s3Put(`bloume-${today}.db`, fs.readFileSync(path.join(dir, `bloume-${today}.db`))).catch((e) => console.error("[backup] S3:", (e as Error).message));
  const keep = Math.max(1, Number(process.env.BACKUP_KEEP_DAYS) || 7);
  const old = fs.readdirSync(dir).filter((f) => /^bloume-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -keep);
  for (const f of old) fs.unlinkSync(path.join(dir, f));
  return true;
}

/** A probe reported: re-evaluate the majority and apply a status change if the effective result changed. */
export async function reevaluateFromProbes(monitorId: string, now = Date.now()) {
  const [m] = await db.select().from(monitors).where(eq(monitors.id, monitorId));
  if (!m || !m.multi || m.paused) return;
  const q = await quorum(m.id, m.intervalSec, now);
  const want = !q.up ? "down" : q.partial ? "degraded" : "up";
  if (want === m.status || m.status === "pending") return;
  if (want === "up" && m.status === "degraded" && m.slowMs > 0 && (m.lastLatency ?? 0) > m.slowMs) return; // still degraded because of the slow threshold
  await recordResult(m, { up: q.up, latency: m.lastLatency, error: q.error ?? undefined }, now, { fromQuorum: true, partial: q.partial });
}

export async function cleanup(days = Number(process.env.DATA_RETENTION_DAYS) || 90) {
  const cutoff = Date.now() - days * 86400000;
  await db.delete(checks).where(lt(checks.ts, cutoff));
  await db.delete(dailyStats).where(lt(dailyStats.day, dayKey(cutoff)));
  await db.delete(events).where(lt(events.ts, cutoff));
  await db.delete(auditLog).where(lt(auditLog.ts, cutoff));
  await db.delete(deliveries).where(lt(deliveries.ts, cutoff));
}

export function startEngine() {
  if (g.__buEngine) return;
  if (process.env.BU_DISABLE_ENGINE === "true") { console.log("[bloume-uptime] monitor engine disabled (BU_DISABLE_ENGINE=true)"); return; }
  g.__buEngine = { timer: setInterval(() => { tick().catch((e) => console.error("[engine] tick", e)); }, 5000), running: new Set(), sslAlert: new Map(), reminders: new Map(), lastClean: 0 };
  g.__buEngine.timer.unref?.();
  setTimeout(() => tick().catch(() => {}), 1500);
  console.log("[bloume-uptime] monitor engine started");
}
export async function stopEngine() {
  if (g.__buEngine) { clearInterval(g.__buEngine.timer); g.__buEngine = undefined; }
  await releaseLeadership();
}
