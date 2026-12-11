import type { NextRequest } from "next/server";
import { db, channels } from "@/db";
import { json, body, withAuth } from "@/lib/api";
import { getPolicy, setPolicy } from "@/lib/escalation";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json(getPolicy()), { admin: true });
export const PUT = withAuth(async (req: NextRequest) => {
  const b = await body<{ steps?: { channelId: string; afterMin: number }[] }>(req);
  return json(setPolicy(Array.isArray(b.steps) ? b.steps : [], (await db.select().from(channels)).map((c) => c.id)));
}, { admin: true });
