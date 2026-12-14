import type { NextRequest } from "next/server";
import { json, body, withAuth } from "@/lib/api";
import { analytics, hourlyChecks, period, setObjective } from "@/lib/analytics-data";
export const dynamic = "force-dynamic";
export const GET = withAuth(async (req: NextRequest) => {
  const q = req.nextUrl.searchParams;
  const p = period(q.get("from"), q.get("to"));
  return json({ ...(await analytics(p)), hours: await hourlyChecks(p, q.get("monitor")) });
});
export const PUT = withAuth(async (req: NextRequest) => {
  const b = await body<{ monitorId?: string; slo?: unknown }>(req);
  return json(setObjective(b.monitorId ? String(b.monitorId) : null, b.slo));
}, { editor: true });
