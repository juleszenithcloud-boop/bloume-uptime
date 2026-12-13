import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db, alerts, channels, monitors } from "@/db";
import { getSetting, setSetting } from "./settings";
import { deliver } from "./notify";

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
export async function openAlert(monitorId: string, now = Date.now()) {
  const [cur] = await db.select().from(alerts).where(and(eq(alerts.monitorId, monitorId), isNull(alerts.resolvedAt)));
  if (cur) return cur;
  return (await db.insert(alerts).values({ monitorId, startedAt: now, token: crypto.randomBytes(16).toString("hex") }).returning())[0];
}
export async function hasOpenAlert(monitorId: string) {
  return (await db.select({ id: alerts.id }).from(alerts).where(and(eq(alerts.monitorId, monitorId), isNull(alerts.resolvedAt)))).length > 0;
}
export async function resolveAlerts(monitorId: string, now = Date.now()) {
  await db.update(alerts).set({ resolvedAt: now }).where(and(eq(alerts.monitorId, monitorId), isNull(alerts.resolvedAt)));
}
export async function ackAlert(by: { token?: string; id?: string }, who: string, now = Date.now()): Promise<boolean> {
  const cond = by.token ? eq(alerts.token, by.token) : by.id ? eq(alerts.id, by.id) : null;
  if (!cond) return false;
  const [a] = await db.select().from(alerts).where(and(cond, isNull(alerts.resolvedAt)));
  if (!a) return false;
  if (!a.ackedAt) await db.update(alerts).set({ ackedAt: now, ackedBy: who.slice(0, 80) }).where(eq(alerts.id, a.id));
  return true;
}

/** Send the next escalation levels for outages nobody acknowledged. Returns how many notifications were sent. */
export async function processEscalations(now = Date.now()): Promise<number> {
  const policy = getPolicy();
  if (!policy.length) return 0;
  let sent = 0;
  const open = await db.select().from(alerts).where(and(isNull(alerts.resolvedAt), isNull(alerts.ackedAt)));
  for (const a of open) {
    const [mon] = await db.select().from(monitors).where(eq(monitors.id, a.monitorId));
    if (!mon || mon.status !== "down") continue;
    let level = a.stepsSent;
    for (; level < policy.length && (now - a.startedAt) / 60000 >= policy[level].afterMin; level++) {
      const [ch] = await db.select().from(channels).where(eq(channels.id, policy[level].channelId));
      if (ch?.enabled) {
        if (await deliver(ch, { kind: "down", monitor: mon.name, monitorId: mon.id, target: mon.target, at: now,
          message: `🚨 ESCALATION level ${level + 1}: still down and not acknowledged after ${policy[level].afterMin} min. ${mon.lastError ?? ""}\nAcknowledge: ${ackUrl(a.token)}`.trim() })) sent++;
      }
    }
    if (level !== a.stepsSent) await db.update(alerts).set({ stepsSent: level }).where(eq(alerts.id, a.id));
  }
  return sent;
}
