import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, statusPages, subscribers } from "@/db";
import { json, err, body } from "@/lib/api";
import { rateLimit } from "@/lib/auth";
import { randomToken } from "@/lib/utils";
import { pageWithMonitors } from "@/lib/stats";
import { publicBase, sendMail, smtpConfig } from "@/lib/subscribers";
export async function POST(req: NextRequest) {
  if (!rateLimit("sub:" + (req.headers.get("x-forwarded-for") ?? "l"), 10)) return err("Too many attempts", 429);
  const b = await body<{ slug?: string; email?: string; monitorIds?: string[] }>(req);
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 200) return err("Invalid email");
  const [p] = await db.select().from(statusPages).where(eq(statusPages.slug, String(b.slug ?? "")));
  if (!p) return err("Not found", 404);
  const token = randomToken(16);
  const shown = new Set((await pageWithMonitors(p.slug))!.monitors.map((m) => m.id));
  const picked = Array.isArray(b.monitorIds) ? b.monitorIds.filter((x) => shown.has(x)) : [];
  const res = await db.insert(subscribers).values({ email, pageId: p.id, token, monitorIds: JSON.stringify(picked) }).onConflictDoNothing().returning();
  const cfg = await smtpConfig();
  // Double opt-in: nobody receives incident emails until the address owner clicks the confirmation link.
  if (res.length && cfg) await sendMail(cfg, email, `Confirm your subscription to ${p.title}`, `Confirm your subscription to incident updates for ${p.title}:\n${publicBase()}/api/public/confirm?token=${token}\n\nIf you did not request this, ignore this email.`).catch(() => {});
  return json({ ok: true });
}
