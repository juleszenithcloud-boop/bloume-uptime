import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { json, err, withAuth } from "@/lib/api";
export const DELETE = withAuth<{ id: string }>(async (_r, { params }) => {
  const { id } = await params;
  const me = await getSessionUser();
  if (me?.id === id) return err("You cannot delete yourself");
  await db.delete(users).where(eq(users.id, id));
  return json({ ok: true });
}, { admin: true });
