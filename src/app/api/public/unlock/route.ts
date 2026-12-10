import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, statusPages } from "@/db";
import { json, err, body } from "@/lib/api";
import { rateLimit } from "@/lib/auth";
import { unlockCookie, unlockToken } from "@/lib/pageaccess";
export async function POST(req: NextRequest) {
  const b = await body<{ slug?: string; password?: string }>(req);
  const slug = String(b.slug ?? "");
  if (!rateLimit("unlock:" + slug, 10) || !rateLimit("unlock-global", 200)) return err("Too many attempts", 429);
  const [p] = await db.select().from(statusPages).where(eq(statusPages.slug, slug));
  if (!p || !p.accessPassword || !(await bcrypt.compare(String(b.password ?? ""), p.accessPassword))) return err("Invalid credentials", 401);
  (await cookies()).set(unlockCookie(slug), unlockToken(p), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 7 * 86400, secure: process.env.COOKIE_SECURE === "true" });
  return json({ ok: true });
}
