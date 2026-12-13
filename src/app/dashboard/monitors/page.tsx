"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Copy, Download, Pause, Play, Plus, Search } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, PageTitle, Select } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { EMPTY, MonitorForm, type MonitorDTO } from "@/components/monitor-form";
import { Modal, toast } from "@/components/overlay";
import { Sparkline } from "@/components/charts";
import { MONITOR_PRESETS } from "@/lib/templates";
import { useT } from "@/components/lang";
import { useReadOnly } from "@/components/role";
import { downloadCsv, since, sortMonitors, splitTags, stateOf, type SortKey } from "@/lib/list-tools";

type M = { id: string; name: string; type: string; target: string; port: number | null; status: string; paused: boolean; lastLatency: number | null; intervalSec: number; uptime24: number | null;
  sslExpiresAt: number | null; tags: string; statusChangedAt: number | null; maintenanceUntil: number | null; spark: { ts: number; latency: number | null; up: boolean }[] };
const FILTERS = ["all", "up", "down", "degraded", "paused"];
export default function Monitors() {
  const t = useT();
  const readOnly = useReadOnly();
  const { data, reload } = useApi<M[]>("/api/monitors", 8000);
  const [modal, setModal] = useState<null | "pick" | MonitorDTO>(null);
  const [q, setQ] = useState("");
  const [f, setF] = useState("all");
  const [sel, setSel] = useState<string[]>([]);
  const [sort, setSort] = useState<SortKey>("recent");
  const [tag, setTag] = useState("");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem("bu-list") ?? "{}"); if (FILTERS.includes(s.f)) setF(s.f); if (s.sort) setSort(s.sort); } catch {}
  }, []);
  const remember = (nf: string, ns: SortKey) => { setF(nf); setSort(ns); localStorage.setItem("bu-list", JSON.stringify({ f: nf, sort: ns })); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("input, textarea, select, [role=dialog]")) return;
      if (e.key === "/") { e.preventDefault(); search.current?.focus(); }
      if (e.key === "n" && !readOnly) { e.preventDefault(); setModal("pick"); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [readOnly]);
  const down = (data ?? []).filter((m) => !m.paused && m.status === "down").length;
  useEffect(() => { document.title = down ? `(${down}) Bloume Uptime` : "Bloume Uptime"; return () => { document.title = "Bloume Uptime"; }; }, [down]);
  const testSelected = async () => {
    const testable = (data ?? []).filter((m) => sel.includes(m.id) && m.type !== "push");
    const res = await Promise.allSettled(testable.map((m) => api<{ up: boolean }>(`/api/monitors/${m.id}/test`, "POST")));
    const ok = res.filter((r) => r.status === "fulfilled" && r.value.up).length;
    toast(t("{ok} of {n} checks succeeded", { ok, n: testable.length }), ok === testable.length); reload();
  };
  const addTag = async () => {
    const value = prompt(t("Tag to add to the selection"))?.trim();
    if (!value) return;
    await Promise.all((data ?? []).filter((m) => sel.includes(m.id)).map((m) => api(`/api/monitors/${m.id}`, "PATCH", { tags: [...new Set([...splitTags(m.tags), value.toLowerCase()])].join(",") })));
    toast(t("{n} monitor(s) updated", { n: sel.length })); reload();
  };
  const bulk = async (action: "pause" | "resume" | "delete") => {
    if (action === "delete" && !confirm(t("Delete {n} monitor(s)?", { n: sel.length }))) return;
    await Promise.all(sel.map((id) => (action === "delete" ? api(`/api/monitors/${id}`, "DELETE") : api(`/api/monitors/${id}`, "PATCH", { paused: action === "pause" }))));
    toast(t("{n} monitor(s) updated", { n: sel.length })); setSel([]); reload();
  };
  const all = data ?? [];
  const tags = [...new Set(all.flatMap((m) => splitTags(m.tags)))].sort();
  const count = (x: string) => (x === "all" ? all.length : all.filter((m) => stateOf(m) === x).length);
  const list = sortMonitors(all.filter((m) => (f === "all" || stateOf(m) === f) && (!tag || splitTags(m.tags).includes(tag)) && (m.name + m.target + m.tags).toLowerCase().includes(q.toLowerCase())), sort);
  const allSelected = list.length > 0 && list.every((m) => sel.includes(m.id));
  const exportCsv = () => downloadCsv("monitors.csv", [["name", "type", "target", "port", "status", "latency_ms", "uptime_24h", "tags"], ...list.map((m) => [m.name, m.type, m.target, m.port, stateOf(m), m.lastLatency, m.uptime24?.toFixed(2), m.tags])]);
  return (
    <>
      <PageTitle title={t("Monitors")}><Button onClick={() => setModal("pick")}><Plus className="h-4 w-4" />{t("New monitor")}</Button></PageTitle>
      {modal === "pick" && <Modal title={t("What do you want to monitor?")} wide onClose={() => setModal(null)}>
        <div className="grid gap-3 sm:grid-cols-3">{MONITOR_PRESETS.map((p) => (
          <button key={p.id} onClick={() => setModal({ ...EMPTY, ...(p.values as Partial<MonitorDTO>) })} className="rounded-xl border border-line bg-panel2 p-4 text-left transition hover:border-accent">
            <div className="mb-2 text-2xl">{p.emoji}</div><div className="text-sm font-medium text-fg">{t(p.name)}</div><div className="text-xs text-mute">{t(p.desc)}</div></button>))}</div></Modal>}
      {modal && modal !== "pick" && <Modal title={t("New monitor")} onClose={() => setModal(null)}><MonitorForm initial={modal} onCancel={() => setModal(null)} onDone={() => { setModal(null); toast(t("Monitor created")); reload(); }} /></Modal>}
      {(data?.length ?? 0) > 0 && <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-52 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-mute" /><Input ref={search} className="pl-9" placeholder={t("Search monitors…")} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="flex gap-1 rounded-lg border border-line bg-panel p-1">{FILTERS.map((x) => <button key={x} onClick={() => remember(x, sort)} className={`rounded-md px-3 py-1 text-xs capitalize ${f === x ? "bg-accent/15 text-fg" : "text-mute hover:text-fg"}`}>{t(x)} <span className="tabular-nums opacity-60">{count(x)}</span></button>)}</div>
        <Select className="w-auto" aria-label={t("Sort by")} value={sort} onChange={(e) => remember(f, e.target.value as SortKey)}><option value="recent">{t("Newest first")}</option><option value="name">{t("Name")}</option><option value="status">{t("Problems first")}</option><option value="latency">{t("Slowest first")}</option><option value="uptime">{t("Lowest uptime first")}</option></Select>
        <Button variant="ghost" title={t("Export the list (CSV)")} onClick={exportCsv}><Download className="h-4 w-4" /></Button></div>}
      {tags.length > 0 && <div className="mb-3 flex flex-wrap gap-1.5">{tags.map((x) => <button key={x} onClick={() => setTag(tag === x ? "" : x)} className={`rounded-full border px-2.5 py-0.5 text-xs ${tag === x ? "border-accent text-fg" : "border-line text-mute hover:text-fg"}`}>{x}</button>)}</div>}
      {!readOnly && list.length > 0 && <label className="mb-2 flex items-center gap-2 pl-4 text-xs text-mute"><input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent))]" checked={allSelected} onChange={() => setSel(allSelected ? [] : list.map((m) => m.id))} />{t("Select all")}</label>}
      {sel.length > 0 && <div className="mb-3 flex items-center gap-2 rounded-lg border border-accent/30 bg-accent/10 px-4 py-2 text-sm"><span className="mr-auto text-fg">{t("{n} selected", { n: sel.length })}</span>
        <Button variant="ghost" onClick={() => bulk("pause")}>{t("Pause")}</Button><Button variant="ghost" onClick={() => bulk("resume")}>{t("Resume")}</Button><Button variant="ghost" onClick={testSelected}>{t("Test now")}</Button><Button variant="ghost" onClick={addTag}>{t("Add tag")}</Button><Button variant="danger" onClick={() => bulk("delete")}>{t("Delete")}</Button><Button safe variant="ghost" onClick={() => setSel([])}>{t("Clear")}</Button></div>}
      <Card>
        {data?.length === 0 && <EmptyState icon="📡" title={t("No monitors yet")}>{t("Pick a preset — website, Minecraft, SSH, database or a cron heartbeat.")}</EmptyState>}
        {data && data.length > 0 && list.length === 0 && <p className="p-6 text-center text-sm text-mute">{t("No monitor matches.")}</p>}
        {list.map((m) => (
          <div key={m.id} className="flex items-center gap-3 border-b border-line pl-4 last:border-0 hover:bg-panel2">
          {!readOnly && <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent))]" checked={sel.includes(m.id)} onChange={(e) => setSel(e.target.checked ? [...sel, m.id] : sel.filter((x) => x !== m.id))} />}
          <Link href={`/dashboard/monitors/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pr-2">
            <div className="min-w-0 flex-1"><div className="flex items-center gap-2 truncate text-sm font-medium text-fg">{m.name}{(m as unknown as { tags: string }).tags?.split(",").filter(Boolean).map((tg: string) => <span key={tg} className="rounded bg-panel2 px-1.5 text-[10px] font-normal text-mute">{tg}</span>)}</div>
              <div className="truncate text-xs text-mute">{m.type.toUpperCase()} · {m.type === "tcp" ? `${m.target}:${m.port}` : m.target || t("heartbeat")} · {t("every")} {m.intervalSec}s{m.status === "down" && !m.paused && m.statusChangedAt ? <span className="text-bad"> · {t("down for")} {since(Date.now() - m.statusChangedAt)}</span> : null}</div></div>
            <Sparkline data={m.spark} className="hidden lg:block" />
            <div className="hidden w-14 text-right text-xs tabular-nums text-mute sm:block">{m.uptime24 != null ? `${m.uptime24.toFixed(1)}%` : "—"}</div>
            <div className="hidden w-16 text-right text-xs tabular-nums text-mute md:block">{m.lastLatency != null ? `${m.lastLatency} ms` : ""}</div>
            {m.sslExpiresAt && m.sslExpiresAt - Date.now() < 14 * 86400000 && <span className="rounded border border-warn/40 px-1.5 text-[10px] text-warn">SSL {Math.max(0, Math.floor((m.sslExpiresAt - Date.now()) / 86400000))}d</span>}
            <Badge status={m.paused ? "paused" : (m as unknown as { maintenanceUntil: number | null }).maintenanceUntil && (m as unknown as { maintenanceUntil: number }).maintenanceUntil > Date.now() ? "maintenance" : m.status} />
          </Link>
          <div className="flex shrink-0 gap-1 pr-3">
            {m.target && <button className="p-1 text-mute hover:text-fg" title={t("Copy address")} aria-label={t("Copy address")} onClick={() => { navigator.clipboard.writeText(m.port ? `${m.target}:${m.port}` : m.target); toast(t("Address copied")); }}><Copy className="h-4 w-4" /></button>}
            {!readOnly && <button className="p-1 text-mute hover:text-fg" title={m.paused ? t("Resume") : t("Pause")} aria-label={m.paused ? t("Resume") : t("Pause")} onClick={async () => { await api(`/api/monitors/${m.id}`, "PATCH", { paused: !m.paused }); reload(); }}>{m.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}</button>}
          </div></div>
        ))}
      </Card>
    </>
  );
}
