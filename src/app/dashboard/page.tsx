"use client";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { Badge, Button, Card, PageTitle, EmptyState } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { toast } from "@/components/overlay";
import { useT } from "@/components/lang";

type O = { alerts: { id: string; monitor: string; monitorId: string; startedAt: number; ackedAt: number | null; ackedBy: string | null }[]; changes: { id: string; name: string; status: string; at: number; error: string | null }[]; uptime: number | null; up: number; down: number; paused: number; avgLatency: number | null; activeIncidents: number;
  monitors: { id: string; name: string; type: string; target: string; status: string; lastLatency: number | null; lastCheckAt: number | null; lastError: string | null }[] };
const ago = (at: number, t: (k: string, v?: Record<string, number>) => string) => { const s = Math.floor((Date.now() - at) / 1000); return s < 60 ? t("just now") : s < 3600 ? t("{n}m ago", { n: Math.floor(s / 60) }) : s < 86400 ? t("{n}h ago", { n: Math.floor(s / 3600) }) : t("{n}d ago", { n: Math.floor(s / 86400) }); };
const ORDER: Record<string, number> = { down: 0, pending: 1, up: 2, paused: 3 };
export default function Overview() {
  const t = useT();
  const { data: o, error } = useApi<O>("/api/overview", 5000);
  const { data: pages } = useApi<unknown[]>("/api/status-pages");
  if (!o) return <p className="text-mute">{error || t("Loading…")}</p>;
  const allUp = o.down === 0 && o.up > 0;
  const kpis: [string, string, string][] = [
    ["Uptime · 30d", o.uptime != null ? `${o.uptime.toFixed(2)}%` : "—", "text-fg"], ["Up", String(o.up), "text-ok"],
    ["Down", String(o.down), o.down ? "text-bad" : "text-fg"], ["Avg latency", o.avgLatency != null ? `${o.avgLatency} ms` : "—", "text-fg"],
    ["Open incidents", String(o.activeIncidents), o.activeIncidents ? "text-warn" : "text-fg"],
  ];
  const steps: [string, boolean, string][] = [["Add your first monitor", o.monitors.length > 0, "/dashboard/monitors"], ["Create a status page", (pages?.length ?? 0) > 0, "/dashboard/status-pages"], ["Connect a notification channel", false, "/dashboard/notifications"]];
  return (
    <>
      <PageTitle title={t("Overview")} />
      {o.monitors.length > 0 && <div className={`mb-6 rounded-xl border px-5 py-4 text-sm font-medium ${o.down ? "border-bad/30 bg-bad/10 text-bad" : allUp ? "border-ok/30 bg-ok/10 text-ok" : "border-line bg-panel text-mute"}`}>
        {o.down ? t(o.down > 1 ? "{n} monitors are down" : "{n} monitor is down", { n: o.down }) : allUp ? t("All systems operational") : t("Waiting for first checks…")}</div>}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {kpis.map(([k, v, c]) => (<Card key={k} className="p-4"><div className="text-xs text-mute">{t(k)}</div><div className={`mt-1 text-2xl font-semibold tabular-nums ${c}`}>{v}</div></Card>))}
      </div>
      {(o.monitors.length === 0 || (pages?.length ?? 0) === 0) && <Card className="mb-6 p-5"><h2 className="mb-3 font-medium text-fg">{t("Get started")}</h2>
        <div className="space-y-2">{steps.map(([label, done, href]) => (<Link key={label} href={href} className="flex items-center justify-between rounded-lg border border-line px-3 py-2.5 text-sm hover:bg-panel2">
          <span className="flex items-center gap-2.5">{done ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <Circle className="h-4 w-4 text-mute" />}{t(label)}</span><ArrowRight className="h-4 w-4 text-mute" /></Link>))}</div></Card>}
      {o.alerts.length > 0 && <Card className="mb-6 border-bad/30"><h2 className="border-b border-line px-4 py-3 text-sm font-medium text-bad">🚨 {t("Open alerts")}</h2>
        {o.alerts.map((a) => (<div key={a.id} className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-sm last:border-0"><Link href={`/dashboard/monitors/${a.monitorId}`} className="text-fg hover:underline">{a.monitor}</Link>
          <span className="text-xs text-mute">{ago(a.startedAt, t)}</span>
          {a.ackedAt ? <span className="text-xs text-ok">✓ {t("Acknowledged by {who}", { who: a.ackedBy ?? "?" })}</span> : <Button variant="ghost" onClick={async () => { await api(`/api/alerts/${a.id}/ack`, "POST"); toast(t("Alert acknowledged")); }}>{t("Acknowledge")}</Button>}</div>))}</Card>}
      {o.changes.length > 0 && <Card className="mb-6"><h2 className="border-b border-line px-4 py-3 text-sm font-medium text-fg">{t("Recent status changes")}</h2>
        {o.changes.map((c) => (<Link key={c.id + c.at} href={`/dashboard/monitors/${c.id}`} className="flex items-center justify-between border-b border-line px-4 py-2.5 text-sm last:border-0 hover:bg-panel2">
          <span className="flex items-center gap-2.5"><Badge status={c.status} />{c.name}{c.status === "down" && c.error ? <span className="text-xs text-mute">· {c.error}</span> : null}</span>
          <span className="text-xs text-mute">{ago(c.at, t)}</span></Link>))}</Card>}
      <Card>
        {o.monitors.length === 0 ? <EmptyState icon="📡" title={t("No monitors yet")}>{t("Add a website, a game server or a cron heartbeat in two clicks.")}</EmptyState> :
          [...o.monitors].sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9)).map((m) => (
          <Link key={m.id} href={`/dashboard/monitors/${m.id}`} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-panel2">
            <div className="min-w-0"><div className="truncate text-sm font-medium text-fg">{m.name}</div><div className="truncate text-xs text-mute">{m.type.toUpperCase()} · {m.target || t("heartbeat")}{m.status === "down" && m.lastError ? ` · ${m.lastError}` : ""}</div></div>
            <div className="flex items-center gap-4 text-xs text-mute"><span className="tabular-nums">{m.lastLatency != null ? `${m.lastLatency} ms` : ""}</span><Badge status={m.status} /></div>
          </Link>))}
      </Card>
    </>
  );
}
