import nodemailer from "nodemailer";
import { eq, inArray } from "drizzle-orm";
import { db, channels, subscribers, statusPages, incidents, incidentUpdates } from "@/db";
import { getSetting } from "./settings";
import { geminiConfigured } from "./gemini";
import { polishIncidentEmail } from "./ai";

export function smtpConfig(): Record<string, string> | null {
  const c = db.select().from(channels).where(eq(channels.type, "email")).all().find((x) => x.enabled);
  return c ? JSON.parse(c.config) : null;
}
export async function sendMail(cfg: Record<string, string>, to: string, subject: string, text: string) {
  const t = nodemailer.createTransport({ host: cfg.host, port: Number(cfg.port) || 587, secure: cfg.secure === "true" || cfg.port === "465", auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined });
  await t.sendMail({ from: cfg.from, to, subject, text });
}
export const publicBase = () => (process.env.PUBLIC_URL || "http://localhost:3000").replace(/\/$/, "");
const base = () => (process.env.PUBLIC_URL || "http://localhost:3000").replace(/\/$/, "");

/** Email every subscriber of the page(s) concerned by an incident. Best effort, never throws. */
export async function notifyIncidentSubscribers(incidentId: string) {
  try {
    const cfg = smtpConfig();
    if (!cfg) return;
    const inc = db.select().from(incidents).where(eq(incidents.id, incidentId)).get();
    if (!inc) return;
    const ups = db.select().from(incidentUpdates).where(eq(incidentUpdates.incidentId, incidentId)).all().sort((a, b) => b.createdAt - a.createdAt);
    const pages = inc.pageId ? db.select().from(statusPages).where(eq(statusPages.id, inc.pageId)).all() : db.select().from(statusPages).all();
    if (!pages.length) return;
    const subs = db.select().from(subscribers).where(inArray(subscribers.pageId, pages.map((p) => p.id))).all().filter((s) => s.confirmed);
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
    for (const s of subs) {
      const p = pages.find((x) => x.id === s.pageId)!, t = texts.get(p.id)!;
      await sendMail(cfg, s.email, t.subject, `${t.body}\n\n${base()}/status/${p.slug}\n\nUnsubscribe: ${base()}/api/public/unsubscribe?token=${s.token}`).catch(() => {});
    }
  } catch {}
}
