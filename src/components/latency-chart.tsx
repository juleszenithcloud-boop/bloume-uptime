"use client";
import { useState } from "react";
import { useT } from "./lang";

type Pt = { ts: number; latency: number | null; up: boolean };
export function LatencyChart({ data }: { data: Pt[] }) {
  const [hover, setHover] = useState<Pt | null>(null);
  const t = useT();
  const W = 800, H = 180, P = 28;
  const pts = data.filter((d) => d.latency != null);
  if (pts.length < 2) return <div className="flex h-44 items-center justify-center text-sm text-mute">{t("Not enough data yet")}</div>;
  const max = Math.max(...pts.map((p) => p.latency!)) * 1.1 || 1;
  const t0 = data[0].ts, t1 = data[data.length - 1].ts || t0 + 1;
  const x = (ts: number) => P + ((ts - t0) / (t1 - t0 || 1)) * (W - P - 6);
  const y = (v: number) => H - 20 - (v / max) * (H - 36);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p.ts).toFixed(1)},${y(p.latency!).toFixed(1)}`).join(" ");
  const area = `${line} L${x(pts[pts.length - 1].ts)},${H - 20} L${x(pts[0].ts)},${H - 20} Z`;
  return (
    <div className="relative">
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" onMouseLeave={() => setHover(null)} onMouseMove={(e) => {
      const r = e.currentTarget.getBoundingClientRect(); const t = t0 + (((e.clientX - r.left) / r.width) * W - P) / (W - P - 6) * (t1 - t0);
      setHover(pts.reduce((a, b) => (Math.abs(b.ts - t) < Math.abs(a.ts - t) ? b : a)));
    }}>
      {[0, 0.5, 1].map((f) => (<g key={f}><line x1={P} x2={W} y1={y(max * f)} y2={y(max * f)} stroke="#232428" /><text x={0} y={y(max * f) + 3} fontSize="9" fill="#8a8f98">{Math.round(max * f)}ms</text></g>))}
      <path d={area} fill="#3ecf8e" opacity="0.1" /><path d={line} fill="none" stroke="#3ecf8e" strokeWidth="1.6" strokeLinejoin="round" />
      {data.filter((d) => !d.up).map((d) => <rect key={d.ts} x={x(d.ts) - 1.5} y={4} width={3} height={H - 24} fill="#f31260" opacity="0.5" />)}
      <text x={P} y={H - 4} fontSize="9" fill="#8a8f98">{new Date(t0).toLocaleString()}</text>
      <text x={W - 6} y={H - 4} fontSize="9" fill="#8a8f98" textAnchor="end">{new Date(t1).toLocaleString()}</text>
      {hover && <g><line x1={x(hover.ts)} x2={x(hover.ts)} y1={4} y2={H - 20} stroke="#8a8f98" strokeDasharray="3 3" /><circle cx={x(hover.ts)} cy={y(hover.latency!)} r={4} fill="#3ecf8e" /></g>}
    </svg>
    {hover && <div className="pointer-events-none absolute right-2 top-0 rounded-md border border-line bg-panel2 px-2.5 py-1.5 text-xs shadow-lg"><b className="text-fg">{hover.latency} ms</b><div className="text-mute">{new Date(hover.ts).toLocaleString()}</div></div>}
    </div>
  );
}

