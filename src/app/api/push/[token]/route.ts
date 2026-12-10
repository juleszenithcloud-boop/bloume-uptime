import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, monitors } from "@/db";
import { json, err } from "@/lib/api";
import { recordPush } from "@/lib/monitor-engine";
export const dynamic = "force-dynamic";
async function handle(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [m] = await db.select().from(monitors).where(eq(monitors.pushToken, token));
  if (!m || m.type !== "push") return err("Unknown token", 404);
  if (m.paused) return json({ ok: true, paused: true });
  const status = req.nextUrl.searchParams.get("status");
  await recordPush(m, status !== "down" && status !== "fail", req.nextUrl.searchParams.get("msg") ?? undefined);
  return json({ ok: true });
}
export { handle as GET, handle as POST };
