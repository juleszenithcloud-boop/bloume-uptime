import { eq, inArray } from "drizzle-orm";
import { db, isPg, monitors, statusPages, statusGroups, statusGroupMonitors } from "@/db";
import { canViewPage } from "@/lib/pageaccess";
import { bus, type CheckEvent } from "@/lib/bus";
import { normalizeOptions } from "@/lib/page-options";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Server-sent events: one message per check of a monitor shown on this page. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!(await canViewPage(slug))) return new Response("Unauthorized", { status: 401 });
  const [p] = await db.select().from(statusPages).where(eq(statusPages.slug, slug));
  if (!p) return new Response("Not found", { status: 404 });
  const gs = await db.select().from(statusGroups).where(eq(statusGroups.pageId, p.id));
  const links = gs.length ? await db.select().from(statusGroupMonitors).where(inArray(statusGroupMonitors.groupId, gs.map((g) => g.id))) : [];
  const ids = new Set(links.map((l) => l.monitorId));
  const enc = new TextEncoder();
  const { showLatency } = normalizeOptions(p.options);
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (s: string) => { try { controller.enqueue(enc.encode(s)); } catch { cleanup(); } };
      const onCheck = (e: CheckEvent) => { if (ids.has(e.monitorId)) send(`data: ${JSON.stringify(showLatency ? e : { ...e, latency: null })}\n\n`); };
      // PostgreSQL: any instance may run the check, so watch the database; SQLite: the engine is in this process.
      const seen = new Map<string, number>();
      let first = true;
      const poll = async () => {
        const rows = await db.select().from(monitors).where(inArray(monitors.id, [...ids]));
        for (const m of rows) {
          const at = m.lastCheckAt ?? 0;
          if (!first && at > (seen.get(m.id) ?? 0)) onCheck({ monitorId: m.id, status: m.status, latency: m.lastLatency, ts: at });
          seen.set(m.id, at);
        }
        first = false;
      };
      let poller: ReturnType<typeof setInterval> | undefined;
      if (isPg && ids.size) { void poll().catch(() => undefined); poller = setInterval(() => { poll().catch(() => undefined); }, 2000); }
      else bus.on("check", onCheck);
      const ping = setInterval(() => send(": ping\n\n"), 25000);
      cleanup = () => { bus.off("check", onCheck); clearInterval(ping); if (poller) clearInterval(poller); try { controller.close(); } catch {} };
      req.signal.addEventListener("abort", cleanup);
      send("retry: 5000\n\ndata: {\"hello\":true}\n\n");
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
}
