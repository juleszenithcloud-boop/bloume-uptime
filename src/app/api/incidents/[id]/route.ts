import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, incidents, incidentUpdates } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
import { notifyIncidentSubscribers } from "@/lib/subscribers";
const STATUSES = ["investigating", "identified", "monitoring", "resolved"];
export const PATCH = withAuth<{ id: string }>(async (req: NextRequest, { params }) => {
  const { id } = await params;
  const b = await body<{ status?: string; message?: string; postmortem?: string }>(req);
  if (b.status === undefined && typeof b.postmortem === "string") {
    const [p] = await db.update(incidents).set({ postmortem: b.postmortem.trim().slice(0, 10000) }).where(eq(incidents.id, id)).returning();
    return p ? json(p) : err("Not found", 404);
  }
  if (!STATUSES.includes(String(b.status))) return err("Invalid status");
  const [i] = await db.update(incidents).set({ status: b.status!, resolvedAt: b.status === "resolved" ? Date.now() : null }).where(eq(incidents.id, id)).returning();
  if (!i) return err("Not found", 404);
  await db.insert(incidentUpdates).values({ incidentId: id, status: b.status!, message: b.message?.trim() || `Status: ${b.status}` });
  void notifyIncidentSubscribers(id);
  return json(i);
}, { editor: true });
export const DELETE = withAuth<{ id: string }>(async (_r, { params }) => {
  await db.delete(incidents).where(eq(incidents.id, (await params).id));
  return json({ ok: true });
}, { editor: true });
