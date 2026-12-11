"use client";
import { useState } from "react";
import { Sparkles, Wand2, ShieldCheck, Trash2 } from "lucide-react";
import { Button, Card, Input, Label, PageTitle, Select } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { toast } from "@/components/overlay";
import { useLang, useT } from "@/components/lang";

type Settings = { geminiConfigured: boolean; geminiModel: string; aiEmails: string; aiLanguage: string; aiRootCause: string };
type Proposal = { summary: string; monitors: { id: string; name: string; tags: string[] }[]; pages: { id: string; description: string; groups: { name: string; monitorIds: string[] }[] }[] };
type Review = { summary: string; findings: { severity: "info" | "warning" | "critical"; title: string; detail: string; action: string }[] };
type Mon = { id: string; name: string; tags: string };
type Page = { id: string; title: string };
const SEV = { critical: "border-bad/40 text-bad", warning: "border-warn/40 text-warn", info: "border-line text-mute" };

export default function AiPage() {
  const t = useT();
  const { lang } = useLang();
  const { data: st, reload } = useApi<Settings>("/api/settings");
  const { data: mons } = useApi<Mon[]>("/api/monitors");
  const { data: pages } = useApi<Page[]>("/api/status-pages");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [applyM, setApplyM] = useState(true);
  const [applyP, setApplyP] = useState(true);
  const [review, setReview] = useState<Review | null>(null);
  const run = async (name: string, fn: () => Promise<void>) => { setBusy(name); try { await fn(); } catch (e) { toast((e as Error).message, false); } setBusy(""); };
  const save = (patch: object, msg = "Settings saved") => run("save", async () => { await api("/api/settings", "PUT", patch); toast(t(msg)); reload(); });
  const name = (id: string) => mons?.find((m) => m.id === id)?.name ?? id;
  const configured = !!st?.geminiConfigured;
  return (
    <>
      <PageTitle title={t("AI assistant")} />
      <Card className="mb-6 p-5">
        <div className="mb-3 flex items-center gap-2 font-medium text-fg"><Sparkles className="h-4 w-4 text-accent" />{t("Google Gemini connection")}</div>
        <form className="grid gap-4 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); if (key) { save({ geminiKey: key }, "Gemini key saved"); setKey(""); } }}>
          <Label className="sm:col-span-2">{t("Gemini API key")}<Input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={configured ? t("Key stored (encrypted) — type a new one to replace it") : "AIza…"} /></Label>
          <Label>{t("Model")}<Input defaultValue={st?.geminiModel} key={st?.geminiModel} onBlur={(e) => e.target.value !== st?.geminiModel && save({ geminiModel: e.target.value })} /></Label>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
            <Button disabled={!key || busy === "save"}>{t("Save key")}</Button>
            <Button type="button" variant="ghost" disabled={!configured || !!busy} onClick={() => run("test", async () => { await api("/api/ai/test", "POST"); toast(t("Gemini connection OK")); })}><ShieldCheck className="h-4 w-4" />{t("Test connection")}</Button>
            {configured && <Button type="button" variant="danger" onClick={() => { if (confirm(t("Remove the Gemini key?"))) save({ geminiKey: "" }, "Gemini key removed"); }}><Trash2 className="h-4 w-4" />{t("Remove key")}</Button>}
            <span className="ml-auto text-xs text-mute">{configured ? `✓ ${t("Configured")}` : t("Not configured")}</span>
          </div>
        </form>
        <p className="mt-4 rounded-lg border border-line bg-panel2 p-3 text-xs text-mute">🔒 {t("Your key is stored encrypted on your server and never sent to the browser. When you use an AI tool, monitor names, hosts/URLs (without credentials or query strings), tags, uptime stats and incident text are sent to Google's Gemini API with your key. Nothing is sent automatically, except the optional AI-written emails below.")}</p>
        <Label className="mt-4 max-w-xs">{t("Language of generated texts")}<Select value={st?.aiLanguage ?? lang} onChange={(e) => save({ aiLanguage: e.target.value })}><option value="en">English</option><option value="fr">Français</option></Select></Label>
      </Card>

      <Card className="mb-6 p-5">
        <div className="mb-1 flex items-center gap-2 font-medium text-fg"><Wand2 className="h-4 w-4 text-accent" />{t("Reorganise everything")}</div>
        <p className="mb-4 text-sm text-mute">{t("Gemini cleans up monitor names, adds tags, and regroups your status pages into logical sections. You review the proposal before anything changes.")}</p>
        <Button disabled={!configured || !!busy || !(mons?.length)} onClick={() => run("organize", async () => setProposal(await api<Proposal>("/api/ai/organize", "POST", { lang })))}>{busy === "organize" ? t("Analysing…") : t("Analyse and propose")}</Button>
        {proposal && <div className="mt-5 space-y-4">
          <p className="rounded-lg bg-panel2 p-3 text-sm text-fg">{proposal.summary}</p>
          <div><label className="mb-2 flex items-center gap-2 text-sm font-medium text-fg"><input type="checkbox" checked={applyM} onChange={(e) => setApplyM(e.target.checked)} />{t("Monitor names & tags")} ({proposal.monitors.length})</label>
            <div className="max-h-56 overflow-y-auto rounded-lg border border-line text-sm">{proposal.monitors.map((m) => { const old = mons?.find((x) => x.id === m.id);
              return (<div key={m.id} className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 last:border-0">
                {old && old.name !== m.name ? <><span className="text-mute line-through">{old.name}</span><span className="text-fg">→ {m.name}</span></> : <span className="text-fg">{m.name}</span>}
                {m.tags.map((tg) => <span key={tg} className="rounded bg-panel2 px-1.5 text-[10px] text-mute">{tg}</span>)}</div>); })}</div></div>
          <div><label className="mb-2 flex items-center gap-2 text-sm font-medium text-fg"><input type="checkbox" checked={applyP} onChange={(e) => setApplyP(e.target.checked)} />{t("Status page structure")} ({proposal.pages.length})</label>
            <div className="space-y-3">{proposal.pages.map((p) => (<div key={p.id} className="rounded-lg border border-line p-3 text-sm"><div className="mb-1 font-medium text-fg">{pages?.find((x) => x.id === p.id)?.title}</div><p className="mb-2 text-xs text-mute">{p.description}</p>
              {p.groups.map((g) => <div key={g.name} className="mb-1"><b className="text-fg">{g.name}</b> <span className="text-mute">— {g.monitorIds.map(name).join(", ")}</span></div>)}</div>))}</div></div>
          <div className="flex gap-2"><Button disabled={!!busy || (!applyM && !applyP)} onClick={() => run("apply", async () => { const r = await api<{ monitors: number; pages: number }>("/api/ai/apply", "POST", { proposal, applyMonitors: applyM, applyPages: applyP }); toast(t("Applied: {m} monitors, {p} pages", { m: r.monitors, p: r.pages })); setProposal(null); })}>{t("Apply")}</Button>
            <Button variant="ghost" onClick={() => setProposal(null)}>{t("Discard")}</Button></div>
        </div>}
      </Card>

      <Card className="mb-6 p-5">
        <div className="mb-1 flex items-center gap-2 font-medium text-fg"><ShieldCheck className="h-4 w-4 text-accent" />{t("Analyse my setup")}</div>
        <p className="mb-4 text-sm text-mute">{t("A senior-SRE style review: flapping monitors, missing alerts, risky intervals, coverage gaps, with concrete actions.")}</p>
        <Button disabled={!configured || !!busy || !(mons?.length)} onClick={() => run("review", async () => setReview(await api<Review>("/api/ai/review", "POST", { lang })))}>{busy === "review" ? t("Analysing…") : t("Run analysis")}</Button>
        {review && <div className="mt-5 space-y-3"><p className="rounded-lg bg-panel2 p-3 text-sm text-fg">{review.summary}</p>
          {review.findings.map((f, i) => (<div key={i} className={`rounded-lg border p-3 text-sm ${SEV[f.severity]}`}><div className="font-medium">{f.title}</div><p className="mt-1 text-mute">{f.detail}</p><p className="mt-1 text-fg">→ {f.action}</p></div>))}</div>}
      </Card>

      <Card className="mb-6 p-5">
        <label className="flex items-center justify-between gap-4 text-sm"><span><b className="text-fg">{t("Probable cause on every outage")}</b><br /><span className="text-mute">{t("When a monitor goes down, Gemini correlates it with the other monitors and the error type, and adds a probable cause to the alert and to the status history. The alert is delayed by a few seconds at most.")}</span></span>
          <input type="checkbox" className="h-4 w-4" disabled={!configured} checked={st?.aiRootCause === "true"} onChange={(e) => save({ aiRootCause: e.target.checked })} /></label>
      </Card>

      <Card className="p-5">
        <label className="flex items-center justify-between gap-4 text-sm"><span><b className="text-fg">{t("AI-written emails")}</b><br /><span className="text-mute">{t("Incident emails to subscribers and the weekly digest are phrased by Gemini (facts unchanged, no links added). Falls back to the plain template on any error.")}</span></span>
          <input type="checkbox" className="h-4 w-4" disabled={!configured} checked={st?.aiEmails === "true"} onChange={(e) => save({ aiEmails: e.target.checked })} /></label>
      </Card>
    </>
  );
}
