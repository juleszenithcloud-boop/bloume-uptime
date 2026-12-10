import { db, monitors } from "@/db";
import { withAuth } from "@/lib/api";
export const dynamic = "force-dynamic";
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
export const GET = withAuth(async () => {
  const ms = await db.select().from(monitors);
  const lines = ["# HELP bloume_monitor_up 1 if the monitor is up", "# TYPE bloume_monitor_up gauge", "# TYPE bloume_monitor_latency_ms gauge"];
  for (const m of ms) {
    const l = `{name="${esc(m.name)}",type="${m.type}"}`;
    lines.push(`bloume_monitor_up${l} ${m.status === "up" ? 1 : 0}`);
    if (m.lastLatency != null) lines.push(`bloume_monitor_latency_ms${l} ${m.lastLatency}`);
  }
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; version=0.0.4" } });
});
