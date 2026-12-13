import nodemailer from "nodemailer";
import { eq, inArray } from "drizzle-orm";
import { db, channels, subscribers, statusPages, statusGroups, statusGroupMonitors, incidents, incidentUpdates } from "@/db";
import { getSetting } from "./settings";
import { geminiConfigured } from "./gemini";
import { parseIds } from "./incident-tools";
import { polishIncidentEmail } from "./ai";

export async function smtpConfig(): Promise<Record<string, string> | null> {
  const c = (await db.select().from(channels).where(eq(channels.type, "email"))).find((x) => x.enabled);
  return c ? JSON.parse(c.config) : null;
}
export async function sendMail(cfg: Record<string, string>, to: string, subject: string, text: string) {
  const t = nodemailer.createTransport({ host: cfg.host, port: Number(cfg.port) || 587, secure: cfg.secure === "true" || cfg.port === "465", auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined });
  await t.sendMail({ from: cfg.from, to, subject, text });
}
export const publicBase = () => (process.env.PUBLIC_URL || "http://localhost:3000").replace(/\/$/, "");
const base = () => (process.env.PUBLIC_URL || "http://localhost:3000").replace(/\/$/, "");

/** A subscriber who picked services only hears about those; events naming no service reach everyone. */
export function wants(sub: { monitorIds: string }, affected: string[]) {
  const picked = parseIds(sub.monitorIds);
  return !picked.length || !affected.length || affected.some((id) => picked.includes(id));
}

/** Announce an upcoming maintenance to subscribers of the pages showing an affected monitor. Never throws. */
export async function notifyMaintenanceSubscribers(title: string, startsAt: number, endsAt: number, monitorIds: string[]) {
  try {
    const cfg = await smtpConfig();
    if (!cfg) return;
    let pages = await db.select().from(statusPages);
    if (monitorIds.length) {
      const links = await db.select().from(statusGroupMonitors).where(inArray(statusGroupMonitors.monitorId, monitorIds));
      const groups = links.length ? await db.select().from(statusGroups).where(inArray(statusGroups.id, links.map((l) => l.groupId))) : [];
      pages = pages.filter((p) => groups.some((g) => g.pageId === p.id));
    }
    if (!pages.length) return;
    const subs = (await db.select().from(subscribers).where(inArray(subscribers.pageId, pages.map((p) => p.id)))).filter((s) => s.confirmed);
    const when = `${new Date(startsAt).toUTCString()} → ${new Date(endsAt).toUTCString()}`;
    for (const s of subs.filter((x) => wants(x, monitorIds))) {
      const p = pages.find((x) => x.id === s.pageId)!;
      await sendMail(cfg, s.email, `[${p.title}] Scheduled maintenance: ${title}`, `${title}\n\n${when}\n\n${base()}/status/${p.slug}\n\nUnsubscribe: ${base()}/api/public/unsubscribe?token=${s.token}`).catch(() => {});
    }
  } catch {}
}

/** Email every subscriber of the page(s) concerned by an incident. Best effort, never throws. */
export async function notifyIncidentSubscribers(incidentId: string) {
  try {
    const cfg = await smtpConfig();
    if (!cfg) return;
    const [inc] = await db.select().from(incidents).where(eq(incidents.id, incidentId));
    if (!inc) return;
    const ups = (await db.select().from(incidentUpdates).where(eq(incidentUpdates.incidentId, incidentId))).sort((a, b) => b.createdAt - a.createdAt);
    const pages = inc.pageId ? await db.select().from(statusPages).where(eq(statusPages.id, inc.pageId)) : await db.select().from(statusPages);
    if (!pages.length) return;
    const subs = (await db.select().from(subscribers).where(inArray(subscribers.pageId, pages.map((p) => p.id)))).filter((s) => s.confirmed);
    const ai = getSetting("aiEmails") === "true" && geminiConfigured();
    const texts = new Map<string, { subject: string; body: string }>();
    for (const p of pages) {
      const status = ups[0]?.status ?? inc.status, message = ups[0]?.message ?? "";
      let t = { subject: `[${p.title}] ${inc.title}`, body: `${status.toUpperCase()}: ${message}\n\nImpact: ${inc.impact}` };
      if (ai) { // AI-written wording; on any failure we fall back to the plain template above
        try { const x = await polishIncidentEmail({ lang: getSetting("aiLanguage"), pageTitle: p.title, incidentTitle: inc.title, impact: inc.impact, status, message }); t = { subject: `[${p.title}] ${x.subject || inc.title}`, body: x.body }; } catch {}
      }
      texts.set(p.id, t);
    }
    const affected = [...parseIds(inc.monitorIds), ...(inc.monitorId ? [inc.monitorId] : [])];
    for (const s of subs.filter((x) => wants(x, affected))) {
      const p = pages.find((x) => x.id === s.pageId)!, t = texts.get(p.id)!;
      await sendMail(cfg, s.email, t.subject, `${t.body}\n\n${base()}/status/${p.slug}\n\nUnsubscribe: ${base()}/api/public/unsubscribe?token=${s.token}`).catch(() => {});
    }
  } catch {}
}
