import fs from "node:fs";
import path from "node:path";
import { count } from "drizzle-orm";
import { db, checks, monitors } from "@/db";
import { json, withAuth } from "@/lib/api";
import { VERSION } from "@/lib/portability";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => {
  const [c] = await db.select({ n: count() }).from(checks);
  const [m] = await db.select({ n: count() }).from(monitors);
  return json({ version: VERSION, node: process.version, uptimeSec: Math.round(process.uptime()), dbBytes: (() => { try { const f = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "bloume-uptime.db"); return fs.statSync(f).size + (fs.existsSync(f + "-wal") ? fs.statSync(f + "-wal").size : 0); } catch { return 0; } })(),
    checks: c.n, monitors: m.n, retentionDays: Number(process.env.DATA_RETENTION_DAYS) || 90 });
});
