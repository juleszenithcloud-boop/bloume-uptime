import { getStatusPageData } from "@/lib/stats";
import { canViewPage } from "@/lib/pageaccess";
export const dynamic = "force-dynamic";
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
/** Calendar feed (iCalendar) of scheduled maintenance windows. */
export async function GET(_r: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!(await canViewPage(slug))) return new Response("Unauthorized", { status: 401 });
  const d = await getStatusPageData(slug);
  if (!d) return new Response("Not found", { status: 404 });
  const events = d.maintenances.map((w) => ["BEGIN:VEVENT", `UID:${w.id}@bloume-uptime`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(w.startsAt)}`, `DTEND:${stamp(w.endsAt)}`, ...(w.recurrence ? [`RRULE:FREQ=${w.recurrence.toUpperCase()}`] : []), `SUMMARY:${esc(`[${d.page.title}] ${w.title}`)}`, "END:VEVENT"].join("\r\n"));
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Bloume Uptime//EN", `X-WR-CALNAME:${esc(d.page.title)} maintenance`, ...events, "END:VCALENDAR"].join("\r\n") + "\r\n";
  return new Response(ics, { headers: { "content-type": "text/calendar; charset=utf-8" } });
}
