import type { NextRequest } from "next/server";
import { db, users } from "@/db";
import { createSession, hashPassword, userCount, rateLimit } from "@/lib/auth";
import { json, err, body } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if ((await userCount()) > 0) return err("Setup already completed", 403);
  if (!rateLimit("setup:" + (req.headers.get("x-forwarded-for") ?? "l"), 10)) return err("Too many attempts", 429);
  const b = await body<{ email?: string; password?: string }>(req);
  const email = String(b.email ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  if (!/^\S+@\S+\.\S+$/.test(email)) return err("Invalid email");
  if (password.length < 8) return err("Password must be at least 8 characters");
  const [u] = await db.insert(users).values({ email, passwordHash: await hashPassword(password) }).returning();
  await createSession(u.id);
  return json({ ok: true });
}
