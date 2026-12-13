"use client";
import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play, Trash2, Zap, Pencil, ExternalLink, Download } from "lucide-react";
import { Badge, Select, Button, Card, PageTitle } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { LatencyChart } from "@/components/latency-chart";
import { UptimeBar } from "@/components/charts";
import { Copy } from "lucide-react";
import { Modal, toast } from "@/components/overlay";
import { MonitorForm, type MonitorDTO } from "@/components/monitor-form";
import { useT } from "@/components/lang";
import { useReadOnly } from "@/components/role";
import { downloadCsv, downtimeMin, since } from "@/lib/list-tools";

type Detail = { monitor: MonitorDTO & { id: string; status: string; paused: boolean; pushToken: string; maintenanceUntil: number | null; lastInfo: string; lastError: string | null; lastLatency: number | null; sslExpiresAt: number | null; lastCheckAt: number | null; statusChangedAt: number | null };
  series: { ts: number; latency: number | null; up: boolean }[]; errors: { id: number; ts: number; code: number | null; error: string | null }[]; uptime: Record<string, number | null>;
  events: { id: number; ts: number; status: string; message: string | null; analysis: string | null }[];
  stats: { avg: number; min: number; max: number; p95: number; checks: number } | null; bars: { day: string; total: number; up: number; level: string }[] };

export default function MonitorPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useT();
  const readOnly = useReadOnly();
  const { id } = use(params);
  const [range, setRange] = useState("24h");
  const { data: d, reload } = useApi<Detail>(`/api/monitors/${id}?range=${range}`, 10000);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState("");
  const { data: st } = useApi<{ geminiConfigured: boolean }>("/api/settings");
  const [why, setWhy] = useState("");
  const router = useRouter();
  if (!d) return <p className="text-mute">{t("Loading…")}</p>;
  const m = d.monitor;
  const run = async () => { setMsg(t("Testing…")); try { const r = await api<{ up: boolean; latency: number | null; error?: string }>(`/api/monitors/${id}/test`, "POST"); toast(r.up ? `UP — ${r.latency ?? "?"} ms` : `DOWN — ${r.error}`, r.up); setMsg(""); reload(); } catch (e) { setMsg((e as Error).message); } };
  const sslDays = m.sslExpiresAt ? Math.floor((m.sslExpiresAt - Date.now()) / 86400000) : null;
  return (
    <>
      <PageTitle title={m.name}>
        {!readOnly && m.status === "down" && <Button variant="ghost" onClick={() => router.push(`/dashboard/incidents?monitor=${m.id}`)}>{t("Create incident")}</Button>}
        {m.type !== "push" && <Button variant="ghost" onClick={run}><Zap className="h-4 w-4" />{t("Test now")}</Button>}
        <Button variant="ghost" onClick={async () => { await api(`/api/monitors/${id}`, "PATCH", { paused: !m.paused }); reload(); }}>{m.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}{m.paused ? t("Resume") : t("Pause")}</Button>
        {!readOnly && st?.geminiConfigured && m.status === "down" && <Button variant="ghost" onClick={async () => { setWhy(t("Analysing…")); try { setWhy((await api<{ analysis: string }>("/api/ai/explain", "POST", { monitorId: id })).analysis); } catch (e) { setWhy(""); toast((e as Error).message, false); } }}>✨ {t("Explain this outage")}</Button>}
        {!readOnly && <Select className="w-auto" value="" onChange={async (e) => { const h = Number(e.target.value); if (e.target.value === "") return; await api(`/api/monitors/${id}`, "PATCH", { maintenanceUntil: h ? Date.now() + h * 3600000 : null }); toast(h ? t("Maintenance for {n}h", { n: h }) : t("Maintenance ended")); reload(); }}>
          <option value="">{t("🛠 Maintenance…")}</option><option value="1">{t("1 hour")}</option><option value="4">{t("4 hours")}</option><option value="24">{t("24 hours")}</option><option value="0">{t("End now")}</option></Select>}
        <Button variant="ghost" title={t("Duplicate")} onClick={async () => { const { id: _i, ...rest } = m as unknown as Record<string, unknown>; void _i; const r = await api<{ id: string }>("/api/monitors", "POST", { ...rest, name: m.name + " (copy)" }); toast(t("Monitor duplicated")); router.push(`/dashboard/monitors/${r.id}`); }}><Copy className="h-4 w-4" /></Button>
        {m.type === "http" && /^https?:\/\//i.test(m.target) && <a href={m.target} target="_blank" rel="noreferrer"><Button variant="ghost" title={t("Open the address")}><ExternalLink className="h-4 w-4" /></Button></a>}
        <Button variant="ghost" title={t("Export the checks (CSV)")} onClick={() => downloadCsv(`${m.name}-${range}.csv`, [["time", "up", "latency_ms"], ...d.series.map((s) => [new Date(s.ts).toISOString(), s.up ? "yes" : "no", s.latency])])}><Download className="h-4 w-4" /></Button>
        <Button variant="ghost" onClick={() => setEditing(!editing)}><Pencil className="h-4 w-4" />{t("Edit")}</Button>
        <Button variant="danger" onClick={async () => { if (confirm(t("Delete this monitor?"))) { await api(`/api/monitors/${id}`, "DELETE"); router.push("/dashboard/monitors"); } }}><Trash2 className="h-4 w-4" /></Button>
      </PageTitle>
      {(m.maintenanceUntil ?? 0) > Date.now() && <p className="mb-4 rounded-lg border border-accent/30 bg-accent/10 px-4 py-2 text-sm text-accent">🛠 {t("In maintenance until")} {new Date(m.maintenanceUntil!).toLocaleString()} — {t("checks are suspended.")}</p>}
      {why && <p className="mb-4 whitespace-pre-line rounded-lg border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-fg">🤖 {why}</p>}
      {msg && <p className="mb-4 text-sm text-mute">{msg}</p>}
      {editing && <Modal title={t("Edit monitor")} onClose={() => setEditing(false)}><MonitorForm initial={m} onCancel={() => setEditing(false)} onDone={() => { setEditing(false); toast(t("Monitor updated")); reload(); }} /></Modal>}
      <p className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-mute">
        {m.statusChangedAt && <span>{t("In this state for")} {since(Date.now() - m.statusChangedAt)}</span>}
        {m.lastInfo && <span className="text-fg">{m.lastInfo.replace(/^Missing security headers/, t("Missing security headers")).replace(/^All common security headers are present$/, t("All common security headers are present"))}</span>}
        {m.lastCheckAt && <span>{t("Last check")} {since(Date.now() - m.lastCheckAt)}</span>}
        <span>{t("every")} {m.intervalSec}s</span>
        {m.type !== "push" && <span>{t("Timeout (ms)")} : {m.timeoutMs}</span>}
      </p>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="p-4"><div className="text-xs text-mute">{t("Status")}</div><div className="mt-2"><Badge status={m.paused ? "paused" : m.status} /></div></Card>
        {(["24h", "7d", "30d", "90d"] as const).map((k) => (<Card key={k} className="p-4"><div className="text-xs text-mute">{t("Uptime")} {t(k)}</div><div className="mt-1 text-xl font-semibold tabular-nums text-fg">{d.uptime[k] != null ? `${d.uptime[k]!.toFixed(2)}%` : "—"}</div>{d.uptime[k] != null && d.uptime[k]! < 100 && <div className="text-[11px] text-mute">{t("{n} min down", { n: downtimeMin(d.uptime[k]!, k === "24h" ? 1 : parseInt(k)) })}</div>}</Card>))}
      </div>
      {m.type === "push" && <Card className="mb-6 p-4 text-sm"><div className="mb-2 flex items-center justify-between text-xs text-mute"><span>{t("Heartbeat — call this URL from your cron (GET or POST)")}</span>
        <button className="hover:text-fg" onClick={() => { navigator.clipboard.writeText(`curl -fsS ${window.location.origin}/api/push/${m.pushToken}`); toast(t("curl command copied")); }}>{t("Copy curl")}</button></div>
        <code className="block break-all rounded-md bg-panel2 p-3 text-accent">curl -fsS {typeof window !== "undefined" ? window.location.origin : ""}/api/push/{m.pushToken}</code>
        <p className="mt-2 text-xs text-mute">{t("Report a failure with")} <code>?status=down&amp;msg=reason</code>.</p></Card>}
      {sslDays != null && <p className={`mb-4 text-sm ${sslDays < 14 ? "text-warn" : "text-mute"}`}>{m.type === "domain" ? t("Domain expires in {n} days", { n: sslDays }) : t("SSL certificate expires in {n} days", { n: sslDays })}</p>}
      <Card className="mb-6 p-4"><h2 className="mb-3 text-sm font-medium text-fg">{t("Last 90 days")}</h2><UptimeBar days={d.bars} labels={{ none: t("No data"), uptime: t("uptime"), failed: t("failed") }} /><div className="mt-1 flex justify-between text-[11px] text-mute"><span>{t("90 days ago")}</span><span>{t("Today")}</span></div></Card>
      <Card className="mb-6 p-4">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-medium text-fg">{t("Latency")}</h2>
          <div className="flex gap-1">{["24h", "7d", "30d"].map((r) => <button key={r} onClick={() => setRange(r)} className={`rounded px-2 py-0.5 text-xs ${range === r ? "bg-panel2 text-fg" : "text-mute"}`}>{t(r)}</button>)}</div></div>
        <LatencyChart data={d.series} />
        {d.stats && <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-4">{([["Average", d.stats.avg], ["Min", d.stats.min], ["p95", d.stats.p95], ["Max", d.stats.max]] as const).map(([k, v]) => <div key={k}><div className="text-xs text-mute">{t(k)}</div><div className="text-lg font-semibold tabular-nums text-fg">{v} ms</div></div>)}</div>}
      </Card>
      <Card className="mb-6">
        <h2 className="border-b border-line px-4 py-3 text-sm font-medium text-fg">{t("Status history")}</h2>
        {d.events.length === 0 && <p className="p-4 text-sm text-mute">{t("No status change yet.")}</p>}
        {d.events.map((e) => (<div key={e.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2 text-xs last:border-0"><Badge status={e.status} /><span className="text-mute">{new Date(e.ts).toLocaleString()}</span><span className="truncate text-mute">{e.message}</span>{e.analysis && <span className="basis-full whitespace-pre-line text-fg">🤖 {e.analysis}</span>}</div>))}
      </Card>
      <Card>
        <h2 className="border-b border-line px-4 py-3 text-sm font-medium text-fg">{t("Recent errors")}</h2>
        {d.errors.length === 0 && <p className="p-4 text-sm text-mute">{t("No errors recorded.")}</p>}
        {d.errors.map((e) => (<div key={e.id} className="flex gap-4 border-b border-line px-4 py-2 text-xs last:border-0"><span className="whitespace-nowrap text-mute">{new Date(e.ts).toLocaleString()}</span><span className="text-bad">{e.code ? `${e.code} · ` : ""}{e.error}</span><button className="ml-auto text-mute hover:text-fg" title={t("Copy")} aria-label={t("Copy")} onClick={() => { navigator.clipboard.writeText(e.error ?? ""); toast(t("Copied")); }}><Copy className="h-3 w-3" /></button></div>))}
      </Card>
    </>
  );
}
