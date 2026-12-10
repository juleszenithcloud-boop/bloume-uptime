import type { NextRequest } from "next/server";
import { db, users } from "@/db";
import { hashPassword } from "@/lib/auth";
import { json, err, body, withAuth } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json((await db.select().from(users)).map((u) => ({ id: u.id, email: u.email, role: u.role, totp: u.totpEnabled, createdAt: u.createdAt }))), { admin: true });
export const POST = withAuth(async (req: NextRequest) => {
  const b = await body<{ email?: string; password?: string; role?: string }>(req);
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return err("Invalid email");
  if (String(b.password ?? "").length < 8) return err("Password must be at least 8 characters");
  if ((await db.select().from(users)).some((u) => u.email === email)) return err("Email already in use");
  const [u] = await db.insert(users).values({ email, passwordHash: await hashPassword(b.password!), role: b.role === "viewer" ? "viewer" : "admin" }).returning();
  return json({ id: u.id, email: u.email, role: u.role }, 201);
}, { admin: true });
