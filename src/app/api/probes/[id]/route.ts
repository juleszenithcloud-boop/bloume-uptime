import { eq } from "drizzle-orm";
import { db, probes, probeResults } from "@/db";
import { json, withAuth } from "@/lib/api";
export const DELETE = withAuth<{ id: string }>(async (_r, { params }) => {
  const { id } = await params;
  await db.delete(probeResults).where(eq(probeResults.probeId, id));
  await db.delete(probes).where(eq(probes.id, id));
  return json({ ok: true });
}, { admin: true });
