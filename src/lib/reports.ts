import { and, gte, lte } from "drizzle-orm";
import { db, dailyStats, monitors } from "@/db";
import { pct } from "./utils";

export async function slaRows(fromDay: string, toDay: string) {
  const ms = await db.select().from(monitors);
  const rows = await db.select().from(dailyStats).where(and(gte(dailyStats.day, fromDay), lte(dailyStats.day, toDay)));
  return ms.map((m) => {
    const r = rows.filter((x) => x.monitorId === m.id);
    const total = r.reduce((a, x) => a + x.total, 0), up = r.reduce((a, x) => a + x.up, 0), lat = r.reduce((a, x) => a + x.latSum, 0);
    return { name: m.name, type: m.type, target: m.target, checks: total, failed: total - up, uptime: pct(up, total), avgLatency: up ? Math.round(lat / up) : null };
  });
}
const csvCell = (v: unknown) => { const s = String(v ?? ""); return /^[=+\-@]/.test(s) ? `'${s}` : /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCsv(rows: Awaited<ReturnType<typeof slaRows>>) {
  const head = ["monitor", "type", "target", "checks", "failed_checks", "uptime_percent", "avg_latency_ms"];
  return [head.join(","), ...rows.map((r) => [r.name, r.type, r.target, r.checks, r.failed, r.uptime ?? "", r.avgLatency ?? ""].map(csvCell).join(","))].join("\n") + "\n";
}
export function monthRange(month: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) throw new Error("month must be YYYY-MM");
  const last = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}
