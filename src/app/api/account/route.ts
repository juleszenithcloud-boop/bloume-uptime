import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { getSessionUser, hashPassword, verifyPassword } from "@/lib/auth";
import { json, err, body, withAuth } from "@/lib/api";
export const PUT = withAuth(async (req: NextRequest) => {
  const u = await getSessionUser();
  if (!u) return err("Sign in with a session to change your account", 403);
  const b = await body<{ currentPassword?: string; newPassword?: string; email?: string }>(req);
  if (!(await verifyPassword(String(b.currentPassword ?? ""), u.passwordHash))) return err("Current password is incorrect", 403);
  const set: Partial<typeof users.$inferInsert> = {};
  if (b.newPassword) { if (b.newPassword.length < 8) return err("Password must be at least 8 characters"); set.passwordHash = await hashPassword(b.newPassword); }
  if (b.email) { if (!/^\S+@\S+\.\S+$/.test(b.email)) return err("Invalid email"); set.email = b.email.trim().toLowerCase(); }
  if (!Object.keys(set).length) return err("Nothing to change");
  await db.update(users).set(set).where(eq(users.id, u.id));
  return json({ ok: true });
}, { self: true });
