import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, incidents, incidentUpdates } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
import { notifyIncidentSubscribers } from "@/lib/subscribers";
const STATUSES = ["investigating", "identified", "monitoring", "resolved"];
export const PATCH = withAuth<{ id: string }>(async (req: NextRequest, { params }) => {
  const { id } = await params;
  const b = await body<{ status?: string; message?: string }>(req);
  if (!STATUSES.includes(String(b.status))) return err("Invalid status");
  const [i] = await db.update(incidents).set({ status: b.status!, resolvedAt: b.status === "resolved" ? Date.now() : null }).where(eq(incidents.id, id)).returning();
  if (!i) return err("Not found", 404);
  await db.insert(incidentUpdates).values({ incidentId: id, status: b.status!, message: b.message?.trim() || `Status: ${b.status}` });
  void notifyIncidentSubscribers(id);
  return json(i);
});
export const DELETE = withAuth<{ id: string }>(async (_r, { params }) => {
  await db.delete(incidents).where(eq(incidents.id, (await params).id));
  return json({ ok: true });
});
