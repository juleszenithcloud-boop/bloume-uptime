"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Plus, Trash2 } from "lucide-react";
import { Button, Card, EmptyState, Input, Label, PageTitle, Select } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { Modal, toast } from "@/components/overlay";
import { useT } from "@/components/lang";
import { useReadOnly } from "@/components/role";
import { nextOccurrence, occurrences } from "@/lib/recurrence";
import { parseIds } from "@/lib/incident-tools";

type W = { id: string; title: string; startsAt: number; endsAt: number; monitorIds: string; recurrence: string; announceHours: number };
const REPEAT: Record<string, string> = { daily: "Every day", weekly: "Every week", monthly: "Every month" };
const local = (ms: number) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function Maintenance() {
  const t = useT();
  const { data, reload } = useApi<W[]>("/api/maintenance", 15000);
  const { data: mons } = useApi<{ id: string; name: string }[]>("/api/monitors");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", start: local(Date.now() + 3600000), end: local(Date.now() + 7200000), ids: [] as string[], recurrence: "", announceHours: 0 });
  const readOnly = useReadOnly();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [err, setErr] = useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    try { await api("/api/maintenance", "POST", { title: f.title, startsAt: new Date(f.start).getTime(), endsAt: new Date(f.end).getTime(), monitorIds: f.ids, recurrence: f.recurrence, announceHours: f.announceHours }); setOpen(false); toast(t("Maintenance scheduled")); reload(); }
    catch (x) { setErr((x as Error).message); }
  };
  const now = Date.now();
  const duplicate = (w: W) => { const len = w.endsAt - w.startsAt, start = now + 3600000; setF({ title: w.title, start: local(start), end: local(start + len), ids: parseIds(w.monitorIds), recurrence: w.recurrence, announceHours: w.announceHours }); setErr(""); setOpen(true); };
  const offset = (month.getDay() + 6) % 7; // weeks start on Monday
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const onDay = (d: number) => (data ?? []).filter((w) => occurrences(w, new Date(month.getFullYear(), month.getMonth(), d).getTime(), new Date(month.getFullYear(), month.getMonth(), d + 1).getTime(), 1).length);
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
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
        <Label>{t("Repeat")}<Select value={f.recurrence} onChange={(e) => setF({ ...f, recurrence: e.target.value })}><option value="">{t("Does not repeat")}</option>{Object.entries(REPEAT).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</Select></Label>
        <Label>{t("Email subscribers beforehand")}<Select value={f.announceHours} onChange={(e) => setF({ ...f, announceHours: Number(e.target.value) })}><option value={0}>{t("No")}</option><option value={1}>{t("1 hour before")}</option><option value={24}>{t("1 day before")}</option><option value={72}>{t("3 days before")}</option></Select></Label>
        {(f.recurrence || f.announceHours > 0) && <p className="text-xs text-mute sm:col-span-2">{f.recurrence && t("Repeats at the same UTC time.")} {f.announceHours > 0 && t("Requires an email channel.")}</p>}
        {err && <p className="text-sm text-bad sm:col-span-2">{err}</p>}
        <div className="sm:col-span-2"><Button>{t("Save")}</Button></div></form></Modal>}
      <Card>
        {data?.length === 0 && <EmptyState icon="🛠" title={t("No maintenance scheduled")}>{t("Checks are paused and the status page shows a notice during the window.")}</EmptyState>}
        {data?.map((w) => { const o = nextOccurrence(w, now); const state = !o ? "done" : now >= o.startsAt ? "active" : "upcoming"; const at = o ?? w; const n = parseIds(w.monitorIds).length;
          return (<div key={w.id} className="flex items-center justify-between border-b border-line px-4 py-3 last:border-0">
            <div><div className="text-sm font-medium text-fg">{w.title}</div><div className="text-xs text-mute">{new Date(at.startsAt).toLocaleString()} → {new Date(at.endsAt).toLocaleString()} · {n ? t("{n} monitor(s)", { n }) : t("All monitors")}{w.recurrence && <> · {t(REPEAT[w.recurrence])}</>}</div></div>
            <div className="flex items-center gap-3"><span className={`text-xs ${state === "active" ? "text-accent" : "text-mute"}`}>{t(state)}</span>
              {!readOnly && <><button className="text-mute hover:text-fg" title={t("Duplicate")} onClick={() => duplicate(w)}><Copy className="h-4 w-4" /></button>
                <button className="text-mute hover:text-bad" title={t("Delete")} onClick={async () => { if (confirm(t("Delete this maintenance?"))) { await api(`/api/maintenance/${w.id}`, "DELETE"); reload(); } }}><Trash2 className="h-4 w-4" /></button></>}</div></div>); })}
      </Card>
      <Card className="mt-4 p-4">
        <div className="mb-3 flex items-center justify-between"><button className="text-mute hover:text-fg" title={t("Previous month")} onClick={() => shift(-1)}><ChevronLeft className="h-4 w-4" /></button>
          <h2 className="text-sm font-medium capitalize text-fg">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2>
          <button className="text-mute hover:text-fg" title={t("Next month")} onClick={() => shift(1)}><ChevronRight className="h-4 w-4" /></button></div>
        <div className="grid grid-cols-7 gap-1 text-xs">
          {Array.from({ length: 7 }, (_, d) => <div key={d} className="text-center text-mute">{new Date(2024, 0, 1 + d).toLocaleDateString(undefined, { weekday: "short" })}</div>)}
          {Array.from({ length: offset }, (_, i) => <div key={"e" + i} />)}
          {Array.from({ length: days }, (_, i) => { const list = onDay(i + 1); return (
            <div key={i} title={list.map((w) => w.title).join(", ")} className={`min-h-14 min-w-0 rounded-md border p-1 ${list.length ? "border-accent/40 bg-accent/10" : "border-line"}`}>
              <div className="text-mute">{i + 1}</div>{list.slice(0, 2).map((w) => <div key={w.id} className="truncate text-accent">{w.title}</div>)}{list.length > 2 && <div className="text-mute">+{list.length - 2}</div>}</div>); })}
        </div>
      </Card>
    </>
  );
}
