"use client";
import { useState } from "react";
import { Card, Input, Label, PageTitle, Select, Button } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { toast } from "@/components/overlay";
import { useT } from "@/components/lang";
import { useReadOnly } from "@/components/role";
import { heatmap } from "@/lib/analytics";
import { downloadCsv, since } from "@/lib/list-tools";

type Row = { id: string; name: string; checks: number; uptime: number | null; avgLatency: number | null; latency: (number | null)[]; trend: number | null; count: number; mttr: number | null; mtbf: number | null; slo: number; ownSlo: number | null; budget: number | null };
type Data = { from: string; to: string; days: string[]; defaultSlo: number; rows: Row[]; hours: { hour: number; total: number; failed: number }[] };
const COLORS = ["#7c83ff", "#3ecf8e", "#f5a524", "#f31260"];
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const dash = <span className="text-mute">—</span>;

/** Daily average latency of the compared monitors. */
function Compare({ days, rows }: { days: string[]; rows: Row[] }) {
  const W = 800, H = 200, P = 40;
  const max = Math.max(1, ...rows.flatMap((r) => r.latency.map((v) => v ?? 0))) * 1.1;
  const x = (i: number) => P + (i / Math.max(1, days.length - 1)) * (W - P - 6);
  const y = (v: number) => H - 20 - (v / max) * (H - 30);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      {[0, 0.5, 1].map((f) => <g key={f}><line x1={P} x2={W} y1={y(max * f)} y2={y(max * f)} className="stroke-line" /><text x={0} y={y(max * f) + 3} fontSize="9" className="fill-mute">{Math.round(max * f)} ms</text></g>)}
      {rows.map((r, n) => <g key={r.id}>
        <path fill="none" stroke={COLORS[n]} strokeWidth="1.8" d={r.latency.map((v, i) => (v == null ? "" : `${r.latency[i - 1] == null ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join(" ")} />
        {r.latency.map((v, i) => (v == null ? null : <circle key={i} cx={x(i)} cy={y(v)} r="2.5" fill={COLORS[n]}><title>{`${r.name} · ${days[i]} · ${v} ms`}</title></circle>))}
      </g>)}
      <text x={P} y={H - 4} fontSize="9" className="fill-mute">{days[0]}</text><text x={W - 6} y={H - 4} fontSize="9" textAnchor="end" className="fill-mute">{days.at(-1)}</text>
    </svg>
  );
}

export default function Analytics() {
  const t = useT();
  const readOnly = useReadOnly();
  const [range, setRange] = useState(() => ({ from: iso(Date.now() - 29 * 86400000), to: iso(Date.now()) }));
  const [monitor, setMonitor] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const { data, reload } = useApi<Data>(`/api/analytics?from=${range.from}&to=${range.to}&monitor=${monitor}`, 60000);
  const save = async (monitorId: string, value: string) => { try { await api("/api/analytics", "PUT", { monitorId, slo: value }); toast(t("Saved")); reload(); } catch (e) { toast((e as Error).message, false); } };
  const rows = data?.rows ?? [];
  const compared = picked.map((id) => rows.find((r) => r.id === id)).filter((r): r is Row => !!r);
  const grid = heatmap(data?.hours ?? [], new Date().getTimezoneOffset());
  const exportCsv = () => downloadCsv(`analytics-${data!.from}_${data!.to}.csv`, [["monitor", "uptime_percent", "slo_percent", "budget_left_percent", "outages", "mttr_min", "mtbf_min", "avg_latency_ms", "latency_trend_percent"],
    ...rows.map((r) => [r.name, r.uptime, r.slo, r.budget, r.count, r.mttr == null ? null : Math.round(r.mttr / 60000), r.mtbf == null ? null : Math.round(r.mtbf / 60000), r.avgLatency, r.trend])]);
  const preset = (n: number) => setRange({ from: iso(Date.now() - (n - 1) * 86400000), to: iso(Date.now()) });
  return (
    <>
      <PageTitle title={t("Analytics")}>{!!rows.length && <Button safe variant="ghost" onClick={exportCsv}>CSV</Button>}</PageTitle>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Label>{t("From")}<Input type="date" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} /></Label>
        <Label>{t("To")}<Input type="date" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} /></Label>
        {[7, 30, 90].map((n) => <Button key={n} safe variant="ghost" onClick={() => preset(n)}>{t("{n} days", { n })}</Button>)}
        {!readOnly && data && <Label className="ml-auto w-40">{t("Default objective (%)")}<Input key={data.defaultSlo} type="number" min={50} max={100} step="0.001" defaultValue={data.defaultSlo} onBlur={(e) => Number(e.target.value) !== data.defaultSlo && save("", e.target.value)} /></Label>}
      </div>
      <Card className="mb-4 overflow-x-auto p-4">
        <div className="mb-2 text-sm font-medium text-fg">{t("Least stable first")}</div>
        <table className="w-full whitespace-nowrap text-sm">
          <thead className="text-left text-xs text-mute"><tr><th className="py-1 pr-3">{t("Compare")}</th><th className="pr-3">{t("Monitor")}</th><th className="pr-3">{t("Availability")}</th><th className="pr-3">{t("Objective")}</th><th className="pr-3">{t("Budget left")}</th><th className="pr-3">{t("Outages")}</th><th className="pr-3" title={t("Mean time to recovery")}>MTTR</th><th className="pr-3" title={t("Mean time between failures")}>MTBF</th><th>{t("Latency")}</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-t border-line">
              <td className="py-1.5 pr-3"><input type="checkbox" aria-label={r.name} checked={picked.includes(r.id)} disabled={!picked.includes(r.id) && picked.length >= 4} onChange={(e) => setPicked(e.target.checked ? [...picked, r.id] : picked.filter((x) => x !== r.id))} /></td>
              <td className="pr-3 font-medium text-fg">{r.name}</td>
              <td className={`pr-3 tabular-nums ${r.uptime != null && r.uptime < r.slo ? "text-bad" : ""}`}>{r.uptime != null ? `${r.uptime.toFixed(3)}%` : dash}</td>
              <td className="pr-3">{readOnly ? `${r.slo}%` : <input key={`${r.ownSlo}-${r.slo}`} type="number" min={50} max={100} step="0.001" defaultValue={r.ownSlo ?? ""} placeholder={String(r.slo)} onBlur={(e) => e.target.value !== String(r.ownSlo ?? "") && save(r.id, e.target.value)} className="w-24 rounded border border-line bg-panel px-2 py-0.5 text-sm" />}</td>
              <td className={`pr-3 tabular-nums ${r.budget == null ? "" : r.budget < 0 ? "text-bad" : r.budget < 25 ? "text-warn" : "text-ok"}`}>{r.budget != null ? `${r.budget}%` : dash}</td>
              <td className="pr-3 tabular-nums">{r.count}</td>
              <td className="pr-3">{r.mttr != null ? since(r.mttr) : dash}</td>
              <td className="pr-3">{r.mtbf != null ? since(r.mtbf) : dash}</td>
              <td className="tabular-nums">{r.avgLatency != null ? `${r.avgLatency} ms` : dash}{r.trend != null && r.trend !== 0 && <span className={`ml-1.5 text-xs ${r.trend > 0 ? "text-warn" : "text-ok"}`} title={t("Trend over the period")}>{r.trend > 0 ? "▲" : "▼"} {Math.abs(r.trend)}%</span>}</td>
            </tr>))}</tbody>
        </table>
        {data && !rows.length && <p className="py-4 text-center text-sm text-mute">{t("No monitor yet")}</p>}
      </Card>
      <Card className="mb-4 p-4">
        <div className="mb-2 flex flex-wrap items-center gap-3 text-sm font-medium text-fg">{t("Latency comparison")}{compared.map((r, i) => <span key={r.id} className="flex items-center gap-1.5 text-xs font-normal text-mute"><span className="h-2 w-2 rounded-full" style={{ background: COLORS[i] }} />{r.name}</span>)}</div>
        {compared.length && data ? <Compare days={data.days} rows={compared} /> : <p className="py-6 text-center text-sm text-mute">{t("Tick up to 4 monitors in the table.")}</p>}
      </Card>
      <Card className="overflow-x-auto p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><span className="text-sm font-medium text-fg">{t("When do checks fail?")}</span>
          <Select className="w-56" value={monitor} onChange={(e) => setMonitor(e.target.value)}><option value="">{t("All monitors")}</option>{rows.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></div>
        <div className="grid min-w-[560px] gap-0.5 text-[10px] text-mute" style={{ gridTemplateColumns: "3rem repeat(24, minmax(0, 1fr))" }}>
          <div />{Array.from({ length: 24 }, (_, h) => <div key={h} className="text-center">{h % 3 === 0 ? `${h}h` : ""}</div>)}
          {grid.map((line, d) => [<div key={"d" + d}>{new Date(2024, 0, 1 + d).toLocaleDateString(undefined, { weekday: "short" })}</div>,
            ...line.map((c, h) => { const rate = c.total ? c.failed / c.total : 0; return <div key={`${d}-${h}`} title={`${h}h · ${c.total ? `${c.failed}/${c.total}` : t("No data")}`} className={`h-4 rounded-sm ${!c.total ? "bg-panel2" : c.failed ? "bg-bad" : "bg-ok/40"}`} style={c.failed ? { opacity: Math.min(1, 0.35 + rate * 3) } : undefined} />; })])}
        </div>
        <p className="mt-2 text-xs text-mute">{t("Red = failed checks, in your time zone.")}</p>
      </Card>
    </>
  );
}
