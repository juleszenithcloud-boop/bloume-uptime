import { desc } from "drizzle-orm";
import { db, auditLog } from "@/db";
import { json, withAuth } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json(await db.select().from(auditLog).orderBy(desc(auditLog.ts)).limit(100)), { admin: true });
