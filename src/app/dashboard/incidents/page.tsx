"use client";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Button, Card, EmptyState, Input, Label, PageTitle, Select, Textarea } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { Modal, toast } from "@/components/overlay";
import { useT } from "@/components/lang";
import { useReadOnly } from "@/components/role";
import { TEMPLATES, durationMs, parseIds, toMarkdown } from "@/lib/incident-tools";
import { downloadCsv, since } from "@/lib/list-tools";

type I = { id: string; title: string; impact: string; status: string; createdAt: number; resolvedAt: number | null; postmortem: string; monitorId: string | null; monitorIds: string; updates: { id: string; status: string; message: string; createdAt: number }[] };
const FLOW = ["investigating", "identified", "monitoring", "resolved"];
const TONE: Record<string, string> = { minor: "text-warn", major: "text-orange-400", critical: "text-bad", maintenance: "text-accent" };
export default function Incidents() {
  const t = useT();
  const readOnly = useReadOnly();
  const { data, reload } = useApi<I[]>("/api/incidents", 10000);
  const [f, setF] = useState({ title: "", impact: "minor", message: "", monitorIds: [] as string[] });
  const { data: mons } = useApi<{ id: string; name: string }[]>("/api/monitors");
  const [preview, setPreview] = useState(false);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [edit, setEdit] = useState<{ id: string; message: string } | null>(null);
  const [pm, setPm] = useState<{ id: string; text: string } | null>(null);
  const affected = (i: I) => [...new Set([...parseIds(i.monitorIds), ...(i.monitorId ? [i.monitorId] : [])])].map((id) => mons?.find((m) => m.id === id)?.name).filter((x): x is string => !!x);
  const shown = data?.filter((i) => (filter === "all" || (filter === "open" ? i.status !== "resolved" : i.status === filter)) &&
    [i.title, ...i.updates.map((u) => u.message), ...affected(i)].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  // "Create incident" on a failing monitor lands here with ?monitor=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("monitor");
    const m = id && mons?.find((x) => x.id === id);
    if (!m) return;
    setF({ title: t("Issue with {name}", { name: m.name }), impact: "major", message: t("We are investigating this issue."), monitorIds: [m.id] });
    setOpen(true);
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mons]);
  const exportCsv = () => downloadCsv("incidents.csv", [["title", "impact", "status", "started", "resolved", "duration_min", "affected"],
    ...(shown ?? []).map((i) => [i.title, i.impact, i.status, new Date(i.createdAt).toISOString(), i.resolvedAt ? new Date(i.resolvedAt).toISOString() : "", Math.round(durationMs(i) / 60000), affected(i).join(" ")])]);
  const exportMd = (i: I) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([toMarkdown(i, affected(i))], { type: "text/markdown;charset=utf-8" })); a.download = "incident-" + new Date(i.createdAt).toISOString().slice(0, 10) + ".md"; a.click(); URL.revokeObjectURL(a.href); };
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const { data: st } = useApi<{ geminiConfigured: boolean }>("/api/settings");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState("");
  const ai = !!st?.geminiConfigured;
  const draft = async (payload: object, apply: (d: { title: string; impact: string; status: string; message: string }) => void, id: string) => { setBusy(id); try { apply(await api("/api/ai/incident", "POST", payload)); } catch (e) { toast((e as Error).message, false); } setBusy(""); };
  const [upd, setUpd] = useState<Record<string, { status: string; message: string }>>({});
  async function create(e: React.FormEvent) { e.preventDefault(); setErr(""); try { await api("/api/incidents", "POST", f); setF({ title: "", impact: "minor", message: "", monitorIds: [] }); setPreview(false); setOpen(false); toast(t("Incident created")); reload(); } catch (x) { setErr((x as Error).message); } }
  return (
    <>
      <PageTitle title={t("Incidents")}>{!!data?.length && <Button safe variant="ghost" onClick={exportCsv}>CSV</Button>}<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t("New incident")}</Button></PageTitle>
      {open && <Modal title={t("New incident")} onClose={() => setOpen(false)}><form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
        <Label className="sm:col-span-2">{t("Template")}<Select value="" onChange={(e) => { const x = TEMPLATES.find((v) => v.id === e.target.value); if (x) setF({ ...f, title: t(x.title), impact: x.impact, message: t(x.message) }); }}>
          <option value="">{t("Choose a template…")}</option>{TEMPLATES.map((x) => <option key={x.id} value={x.id}>{t(x.name)}</option>)}</Select></Label>
        <Label>{t("Title")}<Input required autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Label>
        <Label>{t("Impact")}<Select value={f.impact} onChange={(e) => setF({ ...f, impact: e.target.value })}><option value="minor">{t("Minor")}</option><option value="major">{t("Major")}</option><option value="critical">{t("Critical")}</option><option value="maintenance">{t("Maintenance")}</option></Select></Label>
        {ai && <div className="rounded-lg border border-accent/30 bg-accent/5 p-3 sm:col-span-2"><Label>{t("What happened? (rough notes, any language)")}<Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="api eu timeouts since 14h, db failover in progress" /></Label>
          <Button type="button" variant="ghost" className="mt-2" disabled={!notes.trim() || busy === "new"} onClick={() => draft({ notes }, (d) => setF({ ...f, title: d.title, impact: d.impact, message: d.message }), "new")}>✨ {busy === "new" ? t("Writing…") : t("Draft with AI")}</Button></div>}
        <Label className="sm:col-span-2">{t("Message")}<Textarea rows={3} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Label>
        {!!mons?.length && <div className="sm:col-span-2"><div className="mb-1.5 text-xs font-medium text-mute">{t("Affected monitors")}</div>
          <div className="max-h-32 space-y-1 overflow-y-auto rounded-md border border-line p-2">{mons.map((m) => (
            <label key={m.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.monitorIds.includes(m.id)} onChange={(e) => setF({ ...f, monitorIds: e.target.checked ? [...f.monitorIds, m.id] : f.monitorIds.filter((x) => x !== m.id) })} />{m.name}</label>))}</div></div>}
        {preview && <div className="rounded-xl border border-line bg-panel2 p-4 text-sm sm:col-span-2"><div className="flex justify-between gap-3"><b>📌 {f.title || t("Title")}</b><span className={`text-xs font-semibold uppercase ${TONE[f.impact]}`}>{t(f.impact)}</span></div>
          {f.monitorIds.length > 0 && <p className="mt-1 text-xs text-mute">{t("Affected")} : {mons?.filter((m) => f.monitorIds.includes(m.id)).map((m) => m.name).join(", ")}</p>}
          <p className="mt-2"><b>{t("Investigating")}</b><span className="block whitespace-pre-line text-mute">{f.message.trim() || "We are investigating this issue."}</span></p></div>}
        {err && <p className="text-sm text-bad sm:col-span-2">{err}</p>}<div className="flex gap-2 sm:col-span-2"><Button>{t("Create incident")}</Button><Button type="button" variant="ghost" onClick={() => setPreview(!preview)}>{preview ? t("Hide preview") : t("Preview")}</Button></div>
      </form></Modal>}
      {data?.length === 0 && <Card><EmptyState icon="🎉" title={t("No incidents")}>{t("Create one to inform visitors of your status pages.")}</EmptyState></Card>}
      {!!data?.length && <div className="mb-4 flex flex-wrap gap-2">
        <Input className="min-w-48 flex-1" placeholder={t("Search incidents")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Select className="w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">{t("All statuses")}</option><option value="open">{t("Open")}</option>{FLOW.map((s) => <option key={s} value={s}>{t(s)}</option>)}</Select></div>}
      {!!data?.length && shown?.length === 0 && <p className="py-8 text-center text-sm text-mute">{t("No incident matches")}</p>}
      {shown?.map((i) => { const u = upd[i.id] ?? { status: FLOW[Math.min(FLOW.indexOf(i.status) + 1, 3)], message: "" };
        return (
        <Card key={i.id} className="mb-3 p-5">
          <div className="flex items-center justify-between"><h3 className="font-medium text-fg">{i.title}</h3><span className="text-xs uppercase"><b className={TONE[i.impact]}>{t(i.impact)}</b> <span className="text-mute">· {t(i.status)}</span></span></div>
          <p className="mt-1 text-xs text-mute">{t(i.resolvedAt ? "Lasted" : "Ongoing for")} {since(durationMs(i))}{affected(i).length > 0 && <> · {t("Affected")} : {affected(i).join(", ")}</>}</p>
          <ul className="my-3 space-y-1.5 border-l border-line pl-4 text-sm">{i.updates.map((x) => <li key={x.id}><b className="capitalize">{t(x.status)}</b> <span className="text-xs text-mute">{new Date(x.createdAt).toLocaleString()}</span>{!readOnly && edit?.id !== x.id && <button className="ml-2 text-xs text-mute hover:text-fg" onClick={() => setEdit({ id: x.id, message: x.message })}>{t("Edit")}</button>}
            {edit?.id === x.id ? <form className="mt-1 flex gap-2" onSubmit={async (e) => { e.preventDefault(); try { await api(`/api/incidents/${i.id}/updates/${x.id}`, "PATCH", { message: edit.message }); setEdit(null); reload(); } catch (z) { toast((z as Error).message, false); } }}>
              <Input required autoFocus value={edit.message} onChange={(e) => setEdit({ id: x.id, message: e.target.value })} /><Button>{t("Save")}</Button><Button type="button" variant="ghost" onClick={() => setEdit(null)}>{t("Cancel")}</Button></form>
              : <div className="text-mute">{x.message}</div>}</li>)}</ul>
          {i.status !== "resolved" && !readOnly && <div className="flex flex-wrap gap-2">
            <Select className="w-auto" value={u.status} onChange={(e) => setUpd({ ...upd, [i.id]: { ...u, status: e.target.value } })}>{FLOW.map((s) => <option key={s} value={s}>{t(s)}</option>)}</Select>
            <Input className="min-w-48 flex-1" placeholder={t("Update message")} value={u.message} onChange={(e) => setUpd({ ...upd, [i.id]: { ...u, message: e.target.value } })} />
            {ai && <Button variant="ghost" disabled={busy === i.id} title={t("Draft with AI")} onClick={() => draft({ incidentId: i.id, status: u.status, notes: u.message }, (d) => setUpd({ ...upd, [i.id]: { status: u.status, message: d.message } }), i.id)}>✨</Button>}
            <Button variant="ghost" onClick={async () => { await api(`/api/incidents/${i.id}`, "PATCH", u); toast(t("Update posted")); reload(); }}>{t("Post update")}</Button></div>}
          {i.status === "resolved" && (pm?.id === i.id
            ? <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); try { await api(`/api/incidents/${i.id}`, "PATCH", { postmortem: pm.text }); setPm(null); toast(t("Post-mortem saved")); reload(); } catch (z) { toast((z as Error).message, false); } }}>
              <Textarea rows={6} autoFocus value={pm.text} onChange={(e) => setPm({ id: i.id, text: e.target.value })} placeholder={t("Cause, impact, what we changed…")} /><p className="text-xs text-mute">{t("Shown publicly on your status pages.")}</p>
              <div className="flex gap-2"><Button>{t("Save")}</Button><Button type="button" variant="ghost" onClick={() => setPm(null)}>{t("Cancel")}</Button></div></form>
            : <>{i.postmortem && <div className="rounded-md border border-line p-3 text-sm"><b>{t("Post-mortem")}</b><p className="mt-1 whitespace-pre-line text-mute">{i.postmortem}</p></div>}
              {!readOnly && <Button variant="ghost" className="mt-2" onClick={() => setPm({ id: i.id, text: i.postmortem })}>{i.postmortem ? t("Edit post-mortem") : t("Write a post-mortem")}</Button>}</>)}
          <button className="mr-4 mt-3 text-xs text-mute hover:text-fg" onClick={() => exportMd(i)}>{t("Export (Markdown)")}</button>
          {!readOnly && <button className="mt-3 text-xs text-mute hover:text-bad" onClick={async () => { if (confirm(t("Delete incident?"))) { await api(`/api/incidents/${i.id}`, "DELETE"); reload(); } }}>{t("Delete")}</button>}
        </Card>); })}
    </>
  );
}
