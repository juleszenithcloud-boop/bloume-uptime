import type { NextRequest } from "next/server";
import { json, body, withAuth } from "@/lib/api";
import { allSettings, setSetting } from "@/lib/settings";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json(allSettings()));
export const PUT = withAuth(async (req: NextRequest) => {
  const b = await body<Record<string, unknown>>(req);
  if (b.autoIncidents !== undefined) setSetting("autoIncidents", b.autoIncidents ? "true" : "false");
  if (["minor", "major", "critical"].includes(String(b.autoIncidentImpact))) setSetting("autoIncidentImpact", String(b.autoIncidentImpact));
  if (b.repeatMinutes !== undefined) setSetting("repeatMinutes", String(Math.min(1440, Math.max(0, Math.round(Number(b.repeatMinutes)) || 0))));
  if (b.weeklyDigest !== undefined) setSetting("weeklyDigest", b.weeklyDigest ? "true" : "false");
  return json(allSettings());
});
