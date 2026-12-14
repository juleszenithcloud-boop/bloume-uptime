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
  if (v.parentId && !(await validParent(id, String(v.parentId)))) return err("A monitor cannot depend on itself");
  const [before] = await db.select({ target: monitors.target }).from(monitors).where(eq(monitors.id, id));
  // a new address has its own certificate and content
  if (before && v.target !== undefined && v.target !== before.target) Object.assign(v, { certPrint: "", contentHash: "", lastInfo: "" });
  const [m] = await db.update(monitors).set(v).where(eq(monitors.id, id)).returning();
  return m ? json(m) : err("Not found", 404);
}, { editor: true });
/** The parent must exist and its own chain must not lead back to the monitor. */
async function validParent(id: string, parent: string) {
  for (let cur = parent, i = 0; cur && i < 20; i++) {
    if (cur === id) return false;
    const [p] = await db.select({ parentId: monitors.parentId }).from(monitors).where(eq(monitors.id, cur));
    if (!p) return i > 0;
    cur = p.parentId;
  }
  return true;
}
export const DELETE = withAuth<P>(async (_r, { params }) => {
  const { id } = await params;
  await db.delete(monitors).where(eq(monitors.id, id));
  return json({ ok: true });
}, { editor: true });
