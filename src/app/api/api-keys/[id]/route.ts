import { eq } from "drizzle-orm";
import { db, apiKeys } from "@/db";
import { json, withAuth } from "@/lib/api";
export const DELETE = withAuth<{ id: string }>(async (_r, { params }) => {
  await db.delete(apiKeys).where(eq(apiKeys.id, (await params).id));
  return json({ ok: true });
});
