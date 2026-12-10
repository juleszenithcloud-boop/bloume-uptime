"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button, Card, EmptyState, Input, Label, PageTitle, Select, Textarea } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { Modal, toast } from "@/components/overlay";
import { useT } from "@/components/lang";
import { useReadOnly } from "@/components/role";

type I = { id: string; title: string; impact: string; status: string; createdAt: number; updates: { id: string; status: string; message: string; createdAt: number }[] };
const FLOW = ["investigating", "identified", "monitoring", "resolved"];
const TONE: Record<string, string> = { minor: "text-warn", major: "text-orange-400", critical: "text-bad", maintenance: "text-accent" };
export default function Incidents() {
  const t = useT();
  const readOnly = useReadOnly();
  const { data, reload } = useApi<I[]>("/api/incidents", 10000);
  const [f, setF] = useState({ title: "", impact: "minor", message: "" });
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const { data: st } = useApi<{ geminiConfigured: boolean }>("/api/settings");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState("");
  const ai = !!st?.geminiConfigured;
  const draft = async (payload: object, apply: (d: { title: string; impact: string; status: string; message: string }) => void, id: string) => { setBusy(id); try { apply(await api("/api/ai/incident", "POST", payload)); } catch (e) { toast((e as Error).message, false); } setBusy(""); };
  const [upd, setUpd] = useState<Record<string, { status: string; message: string }>>({});
  async function create(e: React.FormEvent) { e.preventDefault(); setErr(""); try { await api("/api/incidents", "POST", f); setF({ title: "", impact: "minor", message: "" }); setOpen(false); toast(t("Incident created")); reload(); } catch (x) { setErr((x as Error).message); } }
  return (
    <>
      <PageTitle title={t("Incidents")}><Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t("New incident")}</Button></PageTitle>
      {open && <Modal title={t("New incident")} onClose={() => setOpen(false)}><form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
        <Label>{t("Title")}<Input required autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Label>
        <Label>{t("Impact")}<Select value={f.impact} onChange={(e) => setF({ ...f, impact: e.target.value })}><option value="minor">{t("Minor")}</option><option value="major">{t("Major")}</option><option value="critical">{t("Critical")}</option><option value="maintenance">{t("Maintenance")}</option></Select></Label>
        {ai && <div className="rounded-lg border border-accent/30 bg-accent/5 p-3 sm:col-span-2"><Label>{t("What happened? (rough notes, any language)")}<Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="api eu timeouts since 14h, db failover in progress" /></Label>
          <Button type="button" variant="ghost" className="mt-2" disabled={!notes.trim() || busy === "new"} onClick={() => draft({ notes }, (d) => setF({ title: d.title, impact: d.impact, message: d.message }), "new")}>✨ {busy === "new" ? t("Writing…") : t("Draft with AI")}</Button></div>}
        <Label className="sm:col-span-2">{t("Message")}<Textarea rows={3} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Label>
        {err && <p className="text-sm text-bad sm:col-span-2">{err}</p>}<div className="sm:col-span-2"><Button>{t("Create incident")}</Button></div>
      </form></Modal>}
      {data?.length === 0 && <Card><EmptyState icon="🎉" title={t("No incidents")}>{t("Create one to inform visitors of your status pages.")}</EmptyState></Card>}
      {data?.map((i) => { const u = upd[i.id] ?? { status: FLOW[Math.min(FLOW.indexOf(i.status) + 1, 3)], message: "" };
        return (
        <Card key={i.id} className="mb-3 p-5">
          <div className="flex items-center justify-between"><h3 className="font-medium text-fg">{i.title}</h3><span className="text-xs uppercase"><b className={TONE[i.impact]}>{t(i.impact)}</b> <span className="text-mute">· {t(i.status)}</span></span></div>
          <ul className="my-3 space-y-1.5 border-l border-line pl-4 text-sm">{i.updates.map((x) => <li key={x.id}><b className="capitalize">{t(x.status)}</b> <span className="text-xs text-mute">{new Date(x.createdAt).toLocaleString()}</span><div className="text-mute">{x.message}</div></li>)}</ul>
          {i.status !== "resolved" && !readOnly && <div className="flex flex-wrap gap-2">
            <Select className="w-auto" value={u.status} onChange={(e) => setUpd({ ...upd, [i.id]: { ...u, status: e.target.value } })}>{FLOW.map((s) => <option key={s} value={s}>{t(s)}</option>)}</Select>
            <Input className="min-w-48 flex-1" placeholder={t("Update message")} value={u.message} onChange={(e) => setUpd({ ...upd, [i.id]: { ...u, message: e.target.value } })} />
            {ai && <Button variant="ghost" disabled={busy === i.id} title={t("Draft with AI")} onClick={() => draft({ incidentId: i.id, status: u.status, notes: u.message }, (d) => setUpd({ ...upd, [i.id]: { status: u.status, message: d.message } }), i.id)}>✨</Button>}
            <Button variant="ghost" onClick={async () => { await api(`/api/incidents/${i.id}`, "PATCH", u); toast(t("Update posted")); reload(); }}>{t("Post update")}</Button></div>}
          {!readOnly && <button className="mt-3 text-xs text-mute hover:text-bad" onClick={async () => { if (confirm(t("Delete incident?"))) { await api(`/api/incidents/${i.id}`, "DELETE"); reload(); } }}>{t("Delete")}</button>}
        </Card>); })}
    </>
  );
}
