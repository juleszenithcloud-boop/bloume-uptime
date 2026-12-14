import type { NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { db, statusPages } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
import { savePage } from "@/lib/pages";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json((await db.select().from(statusPages).orderBy(desc(statusPages.createdAt))).map(({ accessPassword, ...p }) => ({ ...p, hasPassword: !!accessPassword }))));
export const POST = withAuth(async (req: NextRequest) => {
  try { return json(await savePage(null, await body(req)), 201); } catch (e) { return err((e as Error).message); }
}, { editor: true });
