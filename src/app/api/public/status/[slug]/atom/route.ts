import { incidentsForPage, pageWithMonitors } from "@/lib/stats";
import { canViewPage } from "@/lib/pageaccess";
export const dynamic = "force-dynamic";
const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!(await canViewPage(slug))) return new Response("Unauthorized", { status: 401 });
  const d = await pageWithMonitors(slug);
  if (!d) return new Response("Not found", { status: 404 });
  const base = `${new URL(req.url).origin}/status/${slug}`;
  const items = (await incidentsForPage(d.page.id, d.monitors, Date.now() - 90 * 86400000));
  const at = (ms: number) => new Date(ms).toISOString();
  const updated = Math.max(d.page.createdAt, ...items.flatMap((i) => i.updates.map((u) => u.createdAt)));
  const entries = items.map((i) => `<entry><id>urn:uuid:${i.id}</id><title>${x(`[${i.impact}] ${i.title}`)}</title><link href="${base}/incidents/${i.id}"/><published>${at(i.createdAt)}</published><updated>${at(i.updates[0]?.createdAt ?? i.createdAt)}</updated><content type="text">${x(i.updates.map((u) => `${u.status}: ${u.message}`).join(" | "))}</content></entry>`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><id>${base}</id><title>${x(d.page.title)} — Status</title><link href="${base}"/><updated>${at(updated)}</updated><author><name>${x(d.page.title)}</name></author>${entries}</feed>`;
  return new Response(xml, { headers: { "content-type": "application/atom+xml; charset=utf-8" } });
}
