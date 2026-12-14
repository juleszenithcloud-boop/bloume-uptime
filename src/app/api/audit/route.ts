import type { NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { db, auditLog } from "@/db";
import { json, withAuth } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = withAuth(async (req: NextRequest) => {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();
  const rows = await db.select().from(auditLog).orderBy(desc(auditLog.ts)).limit(q ? 5000 : 100);
  return json(q ? rows.filter((r) => `${r.actor} ${r.action} ${r.detail}`.toLowerCase().includes(q)).slice(0, 500) : rows);
}, { admin: true });
