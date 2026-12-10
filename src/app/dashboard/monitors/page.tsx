"use client";
import Link from "next/link";
import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, PageTitle } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { EMPTY, MonitorForm, type MonitorDTO } from "@/components/monitor-form";
import { Modal, toast } from "@/components/overlay";
import { Sparkline } from "@/components/charts";
import { MONITOR_PRESETS } from "@/lib/templates";
import { useT } from "@/components/lang";
import { useReadOnly } from "@/components/role";

type M = { id: string; name: string; type: string; target: string; port: number | null; status: string; paused: boolean; lastLatency: number | null; intervalSec: number; uptime24: number | null;
  sslExpiresAt: number | null; spark: { ts: number; latency: number | null; up: boolean }[] };
const FILTERS = ["all", "up", "down", "paused"];
export default function Monitors() {
  const t = useT();
  const readOnly = useReadOnly();
  const { data, reload } = useApi<M[]>("/api/monitors", 8000);
  const [modal, setModal] = useState<null | "pick" | MonitorDTO>(null);
  const [q, setQ] = useState("");
  const [f, setF] = useState("all");
  const [sel, setSel] = useState<string[]>([]);
  const bulk = async (action: "pause" | "resume" | "delete") => {
    if (action === "delete" && !confirm(t("Delete {n} monitor(s)?", { n: sel.length }))) return;
    await Promise.all(sel.map((id) => (action === "delete" ? api(`/api/monitors/${id}`, "DELETE") : api(`/api/monitors/${id}`, "PATCH", { paused: action === "pause" }))));
    toast(t("{n} monitor(s) updated", { n: sel.length })); setSel([]); reload();
  };
  const list = (data ?? []).filter((m) => (f === "all" || (f === "paused" ? m.paused : !m.paused && m.status === f)) && (m.name + m.target + (m as unknown as { tags: string }).tags).toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageTitle title={t("Monitors")}><Button onClick={() => setModal("pick")}><Plus className="h-4 w-4" />{t("New monitor")}</Button></PageTitle>
      {modal === "pick" && <Modal title={t("What do you want to monitor?")} wide onClose={() => setModal(null)}>
        <div className="grid gap-3 sm:grid-cols-3">{MONITOR_PRESETS.map((p) => (
          <button key={p.id} onClick={() => setModal({ ...EMPTY, ...(p.values as Partial<MonitorDTO>) })} className="rounded-xl border border-line bg-panel2 p-4 text-left transition hover:border-accent">
            <div className="mb-2 text-2xl">{p.emoji}</div><div className="text-sm font-medium text-fg">{t(p.name)}</div><div className="text-xs text-mute">{t(p.desc)}</div></button>))}</div></Modal>}
      {modal && modal !== "pick" && <Modal title={t("New monitor")} onClose={() => setModal(null)}><MonitorForm initial={modal} onCancel={() => setModal(null)} onDone={() => { setModal(null); toast(t("Monitor created")); reload(); }} /></Modal>}
      {(data?.length ?? 0) > 0 && <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-52 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-mute" /><Input className="pl-9" placeholder={t("Search monitors…")} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="flex gap-1 rounded-lg border border-line bg-panel p-1">{FILTERS.map((x) => <button key={x} onClick={() => setF(x)} className={`rounded-md px-3 py-1 text-xs capitalize ${f === x ? "bg-accent/15 text-fg" : "text-mute hover:text-fg"}`}>{t(x)}</button>)}</div></div>}
      {sel.length > 0 && <div className="mb-3 flex items-center gap-2 rounded-lg border border-accent/30 bg-accent/10 px-4 py-2 text-sm"><span className="mr-auto text-fg">{t("{n} selected", { n: sel.length })}</span>
        <Button variant="ghost" onClick={() => bulk("pause")}>{t("Pause")}</Button><Button variant="ghost" onClick={() => bulk("resume")}>{t("Resume")}</Button><Button variant="danger" onClick={() => bulk("delete")}>{t("Delete")}</Button><Button safe variant="ghost" onClick={() => setSel([])}>{t("Clear")}</Button></div>}
      <Card>
        {data?.length === 0 && <EmptyState icon="📡" title={t("No monitors yet")}>{t("Pick a preset — website, Minecraft, SSH, database or a cron heartbeat.")}</EmptyState>}
        {data && data.length > 0 && list.length === 0 && <p className="p-6 text-center text-sm text-mute">{t("No monitor matches.")}</p>}
        {list.map((m) => (
          <div key={m.id} className="flex items-center gap-3 border-b border-line pl-4 last:border-0 hover:bg-panel2">
          {!readOnly && <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent))]" checked={sel.includes(m.id)} onChange={(e) => setSel(e.target.checked ? [...sel, m.id] : sel.filter((x) => x !== m.id))} />}
          <Link href={`/dashboard/monitors/${m.id}`} className="flex flex-1 items-center gap-4 py-3.5 pr-4">
            <div className="min-w-0 flex-1"><div className="flex items-center gap-2 truncate text-sm font-medium text-fg">{m.name}{(m as unknown as { tags: string }).tags?.split(",").filter(Boolean).map((tg: string) => <span key={tg} className="rounded bg-panel2 px-1.5 text-[10px] font-normal text-mute">{tg}</span>)}</div>
              <div className="truncate text-xs text-mute">{m.type.toUpperCase()} · {m.type === "tcp" ? `${m.target}:${m.port}` : m.target || t("heartbeat")} · {t("every")} {m.intervalSec}s</div></div>
            <Sparkline data={m.spark} className="hidden sm:block" />
            <div className="hidden w-14 text-right text-xs tabular-nums text-mute sm:block">{m.uptime24 != null ? `${m.uptime24.toFixed(1)}%` : "—"}</div>
            <div className="hidden w-16 text-right text-xs tabular-nums text-mute md:block">{m.lastLatency != null ? `${m.lastLatency} ms` : ""}</div>
            {m.sslExpiresAt && m.sslExpiresAt - Date.now() < 14 * 86400000 && <span className="rounded border border-warn/40 px-1.5 text-[10px] text-warn">SSL {Math.max(0, Math.floor((m.sslExpiresAt - Date.now()) / 86400000))}d</span>}
            <Badge status={m.paused ? "paused" : (m as unknown as { maintenanceUntil: number | null }).maintenanceUntil && (m as unknown as { maintenanceUntil: number }).maintenanceUntil > Date.now() ? "maintenance" : m.status} />
          </Link></div>
        ))}
      </Card>
    </>
  );
}
