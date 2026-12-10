import { and, eq } from "drizzle-orm";
import { db, sessions } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { json, err, withAuth } from "@/lib/api";
export const DELETE = withAuth<{ id: string }>(async (_r, { params }) => {
  const u = await getSessionUser();
  if (!u) return err("Session required", 403);
  await db.delete(sessions).where(and(eq(sessions.id, (await params).id), eq(sessions.userId, u.id)));
  return json({ ok: true });
}, { self: true });
