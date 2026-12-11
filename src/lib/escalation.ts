import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db, alerts, channels, monitors } from "@/db";
import { getSetting, setSetting } from "./settings";
import { sendToChannel } from "./notify";

export type Step = { channelId: string; afterMin: number };
export function getPolicy(): Step[] {
  try {
    const p = JSON.parse(getSetting("escalation")) as Step[];
    return (Array.isArray(p) ? p : []).filter((s) => s && typeof s.channelId === "string" && Number(s.afterMin) > 0).map((s) => ({ channelId: s.channelId, afterMin: Number(s.afterMin) })).sort((a, b) => a.afterMin - b.afterMin);
  } catch { return []; }
}
export function setPolicy(steps: Step[], validChannelIds: string[]) {
  const clean = steps.filter((s) => validChannelIds.includes(String(s.channelId))).map((s) => ({ channelId: String(s.channelId), afterMin: Math.min(1440, Math.max(1, Math.round(Number(s.afterMin)) || 1)) })).slice(0, 8);
  setSetting("escalation", JSON.stringify(clean));
  return clean;
}
const publicBase = () => (process.env.PUBLIC_URL || "http://localhost:3000").replace(/\/$/, "");
export const ackUrl = (token: string) => `${publicBase()}/api/ack?token=${token}`;

/** Open (or reuse) the alert tracking an ongoing outage of a monitor. */
export function openAlert(monitorId: string, now = Date.now()) {
  const cur = db.select().from(alerts).where(and(eq(alerts.monitorId, monitorId), isNull(alerts.resolvedAt))).get();
  if (cur) return cur;
  return db.insert(alerts).values({ monitorId, startedAt: now, token: crypto.randomBytes(16).toString("hex") }).returning().get();
}
export function resolveAlerts(monitorId: string, now = Date.now()) {
  db.update(alerts).set({ resolvedAt: now }).where(and(eq(alerts.monitorId, monitorId), isNull(alerts.resolvedAt))).run();
}
export function ackAlert(by: { token?: string; id?: string }, who: string, now = Date.now()): boolean {
  const cond = by.token ? eq(alerts.token, by.token) : by.id ? eq(alerts.id, by.id) : null;
  if (!cond) return false;
  const a = db.select().from(alerts).where(and(cond, isNull(alerts.resolvedAt))).get();
  if (!a) return false;
  if (!a.ackedAt) db.update(alerts).set({ ackedAt: now, ackedBy: who.slice(0, 80) }).where(eq(alerts.id, a.id)).run();
  return true;
}

/** Send the next escalation levels for outages nobody acknowledged. Returns how many notifications were sent. */
export async function processEscalations(now = Date.now()): Promise<number> {
  const policy = getPolicy();
  if (!policy.length) return 0;
  let sent = 0;
  const open = db.select().from(alerts).where(and(isNull(alerts.resolvedAt), isNull(alerts.ackedAt))).all();
  for (const a of open) {
    const mon = db.select().from(monitors).where(eq(monitors.id, a.monitorId)).get();
    if (!mon || mon.status !== "down") continue;
    let level = a.stepsSent;
    for (; level < policy.length && (now - a.startedAt) / 60000 >= policy[level].afterMin; level++) {
      const ch = db.select().from(channels).where(eq(channels.id, policy[level].channelId)).get();
      if (ch?.enabled) {
        try {
          await sendToChannel(ch.type, JSON.parse(ch.config), { kind: "down", monitor: mon.name, monitorId: mon.id, target: mon.target, channelId: ch.id, at: now,
            message: `🚨 ESCALATION level ${level + 1}: still down and not acknowledged after ${policy[level].afterMin} min. ${mon.lastError ?? ""}\nAcknowledge: ${ackUrl(a.token)}`.trim() });
          sent++;
        } catch (e) { console.error("[escalation]", ch.name, (e as Error).message); }
      }
    }
    if (level !== a.stepsSent) db.update(alerts).set({ stepsSent: level }).where(eq(alerts.id, a.id)).run();
  }
  return sent;
}
