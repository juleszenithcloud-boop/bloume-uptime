import type { NextRequest } from "next/server";
import { db, incidents, incidentUpdates } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
import { incidentsWithUpdates } from "@/lib/stats";
import { notifyIncidentSubscribers } from "@/lib/subscribers";
export const dynamic = "force-dynamic";
const IMPACTS = ["minor", "major", "critical", "maintenance"];
export const GET = withAuth(async () => json(await incidentsWithUpdates()));
export const POST = withAuth(async (req: NextRequest) => {
  const b = await body<{ title?: string; impact?: string; message?: string; pageId?: string; monitorIds?: string[] }>(req);
  if (!b.title?.trim()) return err("Title is required");
  if (!IMPACTS.includes(String(b.impact ?? "minor"))) return err("Invalid impact");
  const [i] = await db.insert(incidents).values({ title: b.title.trim(), impact: b.impact ?? "minor", pageId: b.pageId || null, monitorIds: JSON.stringify(Array.isArray(b.monitorIds) ? b.monitorIds.filter((x) => typeof x === "string") : []) }).returning();
  await db.insert(incidentUpdates).values({ incidentId: i.id, status: "investigating", message: b.message?.trim() || "We are investigating this issue." });
  void notifyIncidentSubscribers(i.id);
  return json(i, 201);
}, { editor: true });
