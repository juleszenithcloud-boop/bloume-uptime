import { eq, inArray } from "drizzle-orm";
import { db, statusPages, statusGroups, statusGroupMonitors } from "@/db";
import { canViewPage } from "@/lib/pageaccess";
import { bus, type CheckEvent } from "@/lib/bus";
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
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (s: string) => { try { controller.enqueue(enc.encode(s)); } catch { cleanup(); } };
      const onCheck = (e: CheckEvent) => { if (ids.has(e.monitorId)) send(`data: ${JSON.stringify(e)}\n\n`); };
      bus.on("check", onCheck);
      const ping = setInterval(() => send(": ping\n\n"), 25000);
      cleanup = () => { bus.off("check", onCheck); clearInterval(ping); try { controller.close(); } catch {} };
      req.signal.addEventListener("abort", cleanup);
      send("retry: 5000\n\ndata: {\"hello\":true}\n\n");
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
}
