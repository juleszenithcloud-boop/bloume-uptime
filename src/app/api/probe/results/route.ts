import { eq } from "drizzle-orm";
import { db, monitors } from "@/db";
import { authProbe, saveLocation } from "@/lib/probes";
import { reevaluateFromProbes } from "@/lib/monitor-engine";
import { json, err } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const p = await authProbe(req.headers.get("authorization"));
  if (!p) return err("Invalid API key", 401);
  let list: unknown;
  try { list = await req.json(); } catch { return err("Invalid credentials", 400); }
  let n = 0;
  for (const r of (Array.isArray(list) ? list : []).slice(0, 500)) {
    const o = r as { monitorId?: string; up?: boolean; latency?: number | null; error?: string };
    const [m] = await db.select().from(monitors).where(eq(monitors.id, String(o.monitorId)));
    if (!m?.multi) continue;
    await saveLocation(m.id, p.id, { up: !!o.up, latency: typeof o.latency === "number" ? Math.round(o.latency) : null, error: o.error ? String(o.error).slice(0, 200) : null });
    await reevaluateFromProbes(m.id); n++;
  }
  return json({ ok: true, accepted: n });
}
