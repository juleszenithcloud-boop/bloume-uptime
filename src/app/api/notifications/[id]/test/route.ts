import { eq } from "drizzle-orm";
import { db, channels } from "@/db";
import { json, err, withAuth } from "@/lib/api";
import { sendToChannel } from "@/lib/notify";
export const POST = withAuth<{ id: string }>(async (_r, { params }) => {
  const [c] = await db.select().from(channels).where(eq(channels.id, (await params).id));
  if (!c) return err("Not found", 404);
  try {
    await sendToChannel(c.type, JSON.parse(c.config), { kind: "test", monitor: "Bloume Uptime", message: "This is a test notification.", at: Date.now() });
    return json({ ok: true });
  } catch (e) { return err("Send failed: " + (e as Error).message, 502); }
});
