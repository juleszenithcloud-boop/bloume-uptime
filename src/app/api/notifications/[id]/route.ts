import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, channels } from "@/db";
import { json, body, withAuth } from "@/lib/api";
export const PATCH = withAuth<{ id: string }>(async (req: NextRequest, { params }) => {
  const b = await body<{ enabled?: boolean }>(req);
  await db.update(channels).set({ enabled: Boolean(b.enabled) }).where(eq(channels.id, (await params).id));
  return json({ ok: true });
});
export const DELETE = withAuth<{ id: string }>(async (_r, { params }) => {
  await db.delete(channels).where(eq(channels.id, (await params).id));
  return json({ ok: true });
});
