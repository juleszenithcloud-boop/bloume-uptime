import { cn } from "@/lib/cn";

type Pt = { ts: number; latency: number | null; up: boolean };

export function Sparkline({ data, className }: { data: Pt[]; className?: string }) {
  const pts = data.filter((d) => d.latency != null);
  if (pts.length < 2) return <svg viewBox="0 0 100 24" className={cn("h-6 w-24", className)}><path d="M2,12 L98,12" stroke="currentColor" className="text-line" strokeWidth="1.5" strokeDasharray="3 3" /></svg>;
  const max = Math.max(...pts.map((p) => p.latency!)), min = Math.min(...pts.map((p) => p.latency!));
  const d = pts.map((p, i) => `${i ? "L" : "M"}${(i / (pts.length - 1)) * 96 + 2},${22 - ((p.latency! - min) / (max - min || 1)) * 18}`).join(" ");
  return <svg viewBox="0 0 100 24" className={cn("h-6 w-24", className)}><path d={d} fill="none" stroke="#3ecf8e" strokeWidth="1.5" strokeLinejoin="round" /></svg>;
}

const LEVEL: Record<string, string> = { up: "bg-ok", degraded: "bg-warn", down: "bg-bad", none: "bg-line" };
export function UptimeBar({ days, labels = { none: "No data", uptime: "uptime", failed: "failed" } }: { days: { day: string; total: number; up: number; level: string }[]; labels?: { none: string; uptime: string; failed: string } }) {
  return (
    <div className="flex h-8 items-stretch gap-[2px]">
      {days.map((d, i) => (
        <div key={d.day} className="group relative flex-1">
          <div className={cn("h-full w-full rounded-[2px] transition-opacity group-hover:opacity-70", LEVEL[d.level])} />
          <div className={cn("pointer-events-none absolute bottom-full z-20 mb-2 hidden w-40 rounded-md border border-line bg-panel2 p-2 text-xs shadow-xl group-hover:block",
            i < 20 ? "left-0" : i > days.length - 20 ? "right-0" : "left-1/2 -translate-x-1/2")}>
            <div className="font-medium text-fg">{d.day}</div>
            <div className="text-mute">{d.total ? `${((d.up / d.total) * 100).toFixed(2)}% ${labels.uptime}` : labels.none}</div>
            {d.total > 0 && <div className="text-mute">{d.total - d.up} {labels.failed} / {d.total}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}
