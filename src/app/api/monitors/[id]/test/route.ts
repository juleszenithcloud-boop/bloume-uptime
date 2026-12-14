import { eq } from "drizzle-orm";
import { db, monitors } from "@/db";
import { json, err, withAuth } from "@/lib/api";
import { checkMonitor } from "@/lib/monitor-engine";
export const dynamic = "force-dynamic";
export const POST = withAuth<{ id: string }>(async (_r, { params }) => {
  const { id } = await params;
  const [m] = await db.select().from(monitors).where(eq(monitors.id, id));
  if (!m) return err("Not found", 404);
  if (m.type === "push") return err("Heartbeat monitors cannot be tested; send a ping to the push URL");
  return json(await checkMonitor(m));
}, { editor: true });
