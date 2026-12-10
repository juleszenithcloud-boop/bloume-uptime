import { and, eq, ne } from "drizzle-orm";
import { db, sessions } from "@/db";
import { currentSessionId, getSessionUser } from "@/lib/auth";
import { json, err, withAuth } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => {
  const u = await getSessionUser();
  if (!u) return err("Session required", 403);
  const cur = await currentSessionId();
  const rows = await db.select().from(sessions).where(eq(sessions.userId, u.id));
  return json(rows.map((s) => ({ id: s.id, createdAt: s.createdAt, expiresAt: s.expiresAt, ua: s.ua, current: s.id === cur })));
}, { self: true });
/** Sign out every other session. */
export const DELETE = withAuth(async () => {
  const u = await getSessionUser();
  const cur = await currentSessionId();
  if (!u || !cur) return err("Session required", 403);
  await db.delete(sessions).where(and(eq(sessions.userId, u.id), ne(sessions.id, cur)));
  return json({ ok: true });
}, { self: true });
