import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { createSession, verifyPassword, rateLimit } from "@/lib/auth";
import { json, err, body } from "@/lib/api";
import { verifyTotp } from "@/lib/totp";
import { audit } from "@/lib/audit";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") ?? "local";
  const b = await body<{ email?: string; password?: string; code?: string }>(req);
  // x-forwarded-for can be spoofed when the app is not behind a trusted proxy, so also limit per account and globally.
  if (!rateLimit("login:" + ip) || !rateLimit("login-email:" + String(b.email ?? "").trim().toLowerCase(), 8) || !rateLimit("login-global", 120)) return err("Too many attempts, retry in a minute", 429);
  const [u] = await db.select().from(users).where(eq(users.email, String(b.email ?? "").trim().toLowerCase()));
  if (!u || !(await verifyPassword(String(b.password ?? ""), u.passwordHash))) { audit(String(b.email ?? "?"), "login failed", ip); return err("Invalid credentials", 401); }
  if (u.totpEnabled && u.totpSecret) {
    if (!b.code) return json({ error: "Two-factor code required", totp: true }, 401);
    if (!verifyTotp(u.totpSecret, String(b.code))) { audit(u.email, "2FA failed", ip); return json({ error: "Invalid two-factor code", totp: true }, 401); }
  }
  audit(u.email, "login", ip);
  await createSession(u.id);
  return json({ ok: true });
}
