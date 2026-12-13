import { getStatusPageData } from "@/lib/stats";
import { canViewPage } from "@/lib/pageaccess";
export const dynamic = "force-dynamic";
const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!(await canViewPage(slug))) return new Response("Unauthorized", { status: 401 });
  const d = await getStatusPageData(slug);
  if (!d) return new Response("Not found", { status: 404 });
  const base = new URL(req.url).origin;
  const items = d.incidents.map((i) => `<item><title>${x(`[${i.impact}] ${i.title}`)}</title><guid isPermaLink="false">${i.id}</guid><pubDate>${new Date(i.createdAt).toUTCString()}</pubDate>` +
    `<description>${x(i.updates.map((u) => `${u.status}: ${u.message}`).join(" | ") + (i.postmortem ? ` | Post-mortem: ${i.postmortem}` : ""))}</description></item>`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${x(d.page.title)} — Status</title><link>${base}/status/${slug}</link><description>${x(d.page.description || "Incident feed")}</description>${items}</channel></rss>`;
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
}
