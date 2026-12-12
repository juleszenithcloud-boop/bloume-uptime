import { and, eq } from "drizzle-orm";
import { db, monitors, statusGroupMonitors, statusGroups, statusPages } from "@/db";
import { uptimeFor } from "@/lib/stats";
export const dynamic = "force-dynamic";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Public badge for a monitor — only served when the monitor is shown on a status page. */
export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [m] = await db.select().from(monitors).where(eq(monitors.id, id));
  const shown = !!m && (await db.select({ x: statusGroupMonitors.id }).from(statusGroupMonitors).innerJoin(statusGroups, eq(statusGroups.id, statusGroupMonitors.groupId)).innerJoin(statusPages, eq(statusPages.id, statusGroups.pageId)).where(and(eq(statusGroupMonitors.monitorId, id), eq(statusPages.accessPassword, ""))).limit(1)).length > 0;
  const label = shown ? m!.name.slice(0, 24) : "monitor";
  const up = shown ? await uptimeFor(id, 30) : null;
  const text = shown ? `${m!.status === "down" ? "down" : "up"}${up != null ? ` · ${up.toFixed(2)}%` : ""}` : "unknown";
  const color = !shown ? "#8a8f98" : m!.status === "down" ? "#f31260" : m!.status === "degraded" ? "#f5a524" : "#3ecf8e";
  const lw = label.length * 6.5 + 14, rw = text.length * 6.5 + 14;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${lw + rw}" height="20" role="img"><rect width="${lw}" height="20" rx="3" fill="#232428"/><rect x="${lw}" width="${rw}" height="20" rx="3" fill="${color}"/><rect x="${lw}" width="6" height="20" fill="${color}"/><g fill="#fff" font-family="Verdana,sans-serif" font-size="11" text-anchor="middle"><text x="${lw / 2}" y="14">${esc(label)}</text><text x="${lw + rw / 2}" y="14" fill="#08090a" font-weight="bold">${esc(text)}</text></g></svg>`;
  return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=60", "access-control-allow-origin": "*" } });
}
