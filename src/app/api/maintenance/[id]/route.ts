import { eq } from "drizzle-orm";
import { db, maintenances } from "@/db";
import { json, withAuth } from "@/lib/api";
export const DELETE = withAuth<{ id: string }>(async (_r, { params }) => {
  await db.delete(maintenances).where(eq(maintenances.id, (await params).id));
  return json({ ok: true });
}, { editor: true });
