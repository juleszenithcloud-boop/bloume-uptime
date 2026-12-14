import type { NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { db, monitors } from "@/db";
import { json, err, body, withAuth, callerIsAdmin } from "@/lib/api";
import type { NextRequest as NR } from "next/server";
import { parseMonitorInput } from "@/lib/monitor-input";
import { checkMonitor } from "@/lib/monitor-engine";
import { latencySeries, uptimeFor } from "@/lib/stats";
export const dynamic = "force-dynamic";
export const GET = withAuth(async (req: NR) => {
  const admin = await callerIsAdmin(req);
  const rows = await db.select().from(monitors).orderBy(desc(monitors.createdAt));
  return json(await Promise.all(rows.map(async (m) => ({ ...m, ...(admin ? {} : { basicAuth: "", headers: "{}", body: "", pushToken: "" }), spark: await latencySeries(m.id, 24, 40), uptime24: await uptimeFor(m.id, 1) }))));
});
export const POST = withAuth(async (req: NextRequest) => {
  let v;
  try { v = parseMonitorInput(await body(req)); } catch (e) { return err((e as Error).message); }
  const [m] = await db.insert(monitors).values(v as typeof monitors.$inferInsert).returning();
  if (m.type !== "push") void checkMonitor(m).catch(() => {});
  return json(m, 201);
}, { editor: true });
