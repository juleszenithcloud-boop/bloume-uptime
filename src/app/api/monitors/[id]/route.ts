import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { desc } from "drizzle-orm";
import { db, monitors, events } from "@/db";
import { json, err, body, withAuth, callerIsAdmin } from "@/lib/api";
import { parseMonitorInput } from "@/lib/monitor-input";
import { dailyBars, latencySeries, latencyStats, recentErrors, uptimeFor } from "@/lib/stats";
export const dynamic = "force-dynamic";
type P = { id: string };
export const GET = withAuth<P>(async (req: NextRequest, { params }) => {
  const { id } = await params;
  const [m] = await db.select().from(monitors).where(eq(monitors.id, id));
  if (!m) return err("Not found", 404);
  const range = req.nextUrl.searchParams.get("range") ?? "24h";
  const hours = range === "30d" ? 720 : range === "7d" ? 168 : 24;
  const admin = await callerIsAdmin(req);
  return json({
    monitor: admin ? m : { ...m, basicAuth: "", headers: "{}", body: "", pushToken: "" }, series: await latencySeries(id, hours), stats: await latencyStats(id, hours), bars: (await dailyBars([id], 90))[id], errors: await recentErrors(id), events: await db.select().from(events).where(eq(events.monitorId, id)).orderBy(desc(events.ts)).limit(15),
    uptime: { "24h": await uptimeFor(id, 1), "7d": await uptimeFor(id, 7), "30d": await uptimeFor(id, 30), "90d": await uptimeFor(id, 90) },
  });
});
export const PATCH = withAuth<P>(async (req: NextRequest, { params }) => {
  const { id } = await params;
  let v;
  try { v = parseMonitorInput(await body(req), true); } catch (e) { return err((e as Error).message); }
  if (!Object.keys(v).length) return err("Nothing to update");
  const [m] = await db.update(monitors).set(v).where(eq(monitors.id, id)).returning();
  return m ? json(m) : err("Not found", 404);
});
export const DELETE = withAuth<P>(async (_r, { params }) => {
  const { id } = await params;
  await db.delete(monitors).where(eq(monitors.id, id));
  return json({ ok: true });
});
