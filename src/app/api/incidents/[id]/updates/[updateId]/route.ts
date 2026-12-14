import type { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, incidentUpdates } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
/** Correct the text of a published update. Subscribers are not emailed again. */
export const PATCH = withAuth<{ id: string; updateId: string }>(async (req: NextRequest, { params }) => {
  const { id, updateId } = await params;
  const message = String((await body<{ message?: string }>(req)).message ?? "").trim();
  if (!message) return err("Message is required");
  const [u] = await db.update(incidentUpdates).set({ message }).where(and(eq(incidentUpdates.id, updateId), eq(incidentUpdates.incidentId, id))).returning();
  return u ? json(u) : err("Not found", 404);
}, { editor: true });
