import { count } from "drizzle-orm";
import { db, checks, monitors, getSqlite } from "@/db";
import { json, withAuth } from "@/lib/api";
import { VERSION } from "@/lib/portability";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => {
  const [c] = await db.select({ n: count() }).from(checks);
  const [m] = await db.select({ n: count() }).from(monitors);
  return json({ version: VERSION, node: process.version, uptimeSec: Math.round(process.uptime()), dbBytes: getSqlite().serialize().length,
    checks: c.n, monitors: m.n, retentionDays: Number(process.env.DATA_RETENTION_DAYS) || 90 });
});
