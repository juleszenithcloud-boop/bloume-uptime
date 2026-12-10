import nodemailer from "nodemailer";
import { eq, inArray } from "drizzle-orm";
import { db, channels, subscribers, statusPages, incidents, incidentUpdates } from "@/db";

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
    for (const s of subs) {
      const p = pages.find((x) => x.id === s.pageId)!;
      await sendMail(cfg, s.email, `[${p.title}] ${inc.title}`,
        `${ups[0]?.status.toUpperCase() ?? inc.status.toUpperCase()}: ${ups[0]?.message ?? ""}\n\nImpact: ${inc.impact}\n${base()}/status/${p.slug}\n\nUnsubscribe: ${base()}/api/public/unsubscribe?token=${s.token}`).catch(() => {});
    }
  } catch {}
}
