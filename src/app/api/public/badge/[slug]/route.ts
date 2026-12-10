import { getStatusPageData } from "@/lib/stats";
import { canViewPage } from "@/lib/pageaccess";
export const dynamic = "force-dynamic";
const LABEL = { operational: ["operational", "#3ecf8e"], degraded: ["degraded", "#f5a524"], outage: ["outage", "#f31260"], maintenance: ["maintenance", "#7c83ff"] } as const;
export async function GET(_r: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const d = (await canViewPage(slug)) ? await getStatusPageData(slug) : null;
  const [text, color] = d ? LABEL[d.overall] : (["unknown", "#8a8f98"] as const);
  const l = "status", lw = 52, rw = text.length * 7 + 14, w = lw + rw;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${l}: ${text}"><rect width="${lw}" height="20" rx="3" fill="#232428"/><rect x="${lw}" width="${rw}" height="20" rx="3" fill="${color}"/><rect x="${lw}" width="6" height="20" fill="${color}"/><g fill="#fff" font-family="Verdana,sans-serif" font-size="11" text-anchor="middle"><text x="${lw / 2}" y="14">${l}</text><text x="${lw + rw / 2}" y="14" fill="#08090a" font-weight="bold">${text}</text></g></svg>`;
  return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=60" } });
}
