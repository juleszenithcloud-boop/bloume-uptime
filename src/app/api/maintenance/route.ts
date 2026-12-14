import type { NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { db, maintenances } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
import { RECURRENCES, tooLong } from "@/lib/recurrence";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json(await db.select().from(maintenances).orderBy(desc(maintenances.startsAt))));
export const POST = withAuth(async (req: NextRequest) => {
  const b = await body<{ title?: string; startsAt?: number; endsAt?: number; monitorIds?: string[]; recurrence?: string; announceHours?: number }>(req);
  if (!b.title?.trim()) return err("Title is required");
  if (!b.startsAt || !b.endsAt || b.endsAt <= b.startsAt) return err("End must be after start");
  const recurrence = String(b.recurrence ?? "");
  if (!(RECURRENCES as readonly string[]).includes(recurrence)) return err("Invalid recurrence");
  if (tooLong(recurrence, b.endsAt - b.startsAt)) return err("The window is longer than its repeat interval");
  const announceHours = Math.min(168, Math.max(0, Math.floor(Number(b.announceHours) || 0)));
  const [w] = await db.insert(maintenances).values({ title: b.title.trim(), startsAt: b.startsAt, endsAt: b.endsAt, monitorIds: JSON.stringify(b.monitorIds ?? []), recurrence, announceHours }).returning();
  return json(w, 201);
}, { editor: true });
