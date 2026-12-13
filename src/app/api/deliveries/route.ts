import { desc } from "drizzle-orm";
import { db, deliveries } from "@/db";
import { json, withAuth } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json(await db.select().from(deliveries).orderBy(desc(deliveries.ts)).limit(100)), { admin: true });
