import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, pushSubscriptions } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { json, err, body, withAuth } from "@/lib/api";
import { vapidPublicKey } from "@/lib/push";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json({ publicKey: vapidPublicKey(), subscriptions: (await db.select().from(pushSubscriptions)).length }), { self: true });
export const POST = withAuth(async (req: NextRequest) => {
  const b = await body<{ endpoint?: string; keys?: { p256dh?: string; auth?: string } }>(req);
  if (!b.endpoint?.startsWith("https://") || !b.keys?.p256dh || !b.keys?.auth) return err("Invalid subscription");
  const u = await getSessionUser();
  await db.insert(pushSubscriptions).values({ endpoint: b.endpoint, p256dh: b.keys.p256dh, auth: b.keys.auth, userEmail: u?.email ?? "" })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { p256dh: b.keys.p256dh, auth: b.keys.auth } });
  return json({ ok: true }, 201);
}, { self: true });
export const DELETE = withAuth(async (req: NextRequest) => {
  const b = await body<{ endpoint?: string }>(req);
  if (b.endpoint) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, b.endpoint));
  return json({ ok: true });
}, { self: true });
