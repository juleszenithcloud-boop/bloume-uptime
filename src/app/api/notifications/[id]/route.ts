import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, channels } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
import { normalizeChannelOptions } from "@/lib/alert-rules";
export const PATCH = withAuth<{ id: string }>(async (req: NextRequest, { params }) => {
  const b = await body<{ enabled?: boolean; events?: string[]; options?: unknown }>(req);
  const set: Partial<typeof channels.$inferInsert> = {};
  if (typeof b.enabled === "boolean") set.enabled = b.enabled;
  if (Array.isArray(b.events)) set.events = b.events.filter((e) => ["down", "up", "ssl", "slow", "change"].includes(e)).join(",");
  if (b.options !== undefined) set.options = JSON.stringify(normalizeChannelOptions(b.options));
  if (!Object.keys(set).length) return err("Nothing to change");
  await db.update(channels).set(set).where(eq(channels.id, (await params).id));
  return json({ ok: true });
});
export const DELETE = withAuth<{ id: string }>(async (_r, { params }) => {
  await db.delete(channels).where(eq(channels.id, (await params).id));
  return json({ ok: true });
});
