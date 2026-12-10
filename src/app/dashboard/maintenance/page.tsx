"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Card, EmptyState, Input, Label, PageTitle } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { Modal, toast } from "@/components/overlay";
import { useT } from "@/components/lang";

type W = { id: string; title: string; startsAt: number; endsAt: number; monitorIds: string };
const local = (ms: number) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function Maintenance() {
  const t = useT();
  const { data, reload } = useApi<W[]>("/api/maintenance", 15000);
  const { data: mons } = useApi<{ id: string; name: string }[]>("/api/monitors");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", start: local(Date.now() + 3600000), end: local(Date.now() + 7200000), ids: [] as string[] });
  const [err, setErr] = useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    try { await api("/api/maintenance", "POST", { title: f.title, startsAt: new Date(f.start).getTime(), endsAt: new Date(f.end).getTime(), monitorIds: f.ids }); setOpen(false); toast(t("Maintenance scheduled")); reload(); }
    catch (x) { setErr((x as Error).message); }
  };
  const now = Date.now();
  return (
    <>
      <PageTitle title={t("Maintenance")}><Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t("Schedule maintenance")}</Button></PageTitle>
      {open && <Modal title={t("Schedule maintenance")} onClose={() => setOpen(false)}><form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Label className="sm:col-span-2">{t("Title")}<Input required autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Database upgrade" /></Label>
        <Label>{t("Starts")}<Input type="datetime-local" required value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Label>
        <Label>{t("Ends")}<Input type="datetime-local" required value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Label>
        <div className="sm:col-span-2"><div className="mb-1.5 text-xs font-medium text-mute">{t("Affected monitors (none selected = all)")}</div>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-line p-2">{mons?.map((m) => (
            <label key={m.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.ids.includes(m.id)} onChange={(e) => setF({ ...f, ids: e.target.checked ? [...f.ids, m.id] : f.ids.filter((x) => x !== m.id) })} />{m.name}</label>))}</div></div>
        {err && <p className="text-sm text-bad sm:col-span-2">{err}</p>}
        <div className="sm:col-span-2"><Button>{t("Save")}</Button></div></form></Modal>}
      <Card>
        {data?.length === 0 && <EmptyState icon="🛠" title={t("No maintenance scheduled")}>{t("Checks are paused and the status page shows a notice during the window.")}</EmptyState>}
        {data?.map((w) => { const state = now >= w.endsAt ? "done" : now >= w.startsAt ? "active" : "upcoming"; const n = (JSON.parse(w.monitorIds) as string[]).length;
          return (<div key={w.id} className="flex items-center justify-between border-b border-line px-4 py-3 last:border-0">
            <div><div className="text-sm font-medium text-fg">{w.title}</div><div className="text-xs text-mute">{new Date(w.startsAt).toLocaleString()} → {new Date(w.endsAt).toLocaleString()} · {n ? t("{n} monitor(s)", { n }) : t("All monitors")}</div></div>
            <div className="flex items-center gap-3"><span className={`text-xs ${state === "active" ? "text-accent" : "text-mute"}`}>{t(state)}</span>
              <button className="text-mute hover:text-bad" onClick={async () => { await api(`/api/maintenance/${w.id}`, "DELETE"); reload(); }}><Trash2 className="h-4 w-4" /></button></div></div>); })}
      </Card>
    </>
  );
}
