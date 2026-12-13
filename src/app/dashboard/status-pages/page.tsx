"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Copy, ExternalLink, Files, Plus, Trash2, Wand2 } from "lucide-react";
import { Button, Card, EmptyState, Input, Label, PageTitle, Select, Textarea } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { Modal, toast } from "@/components/overlay";
import { TemplateThumb } from "@/components/template-thumb";
import { STATUS_TEMPLATES, autoGroups, type StatusTemplate } from "@/lib/templates";
import { useT } from "@/components/lang";
import { PagePreview } from "@/components/page-preview";
import { DEFAULT_STYLE, normalizeStyle, type PageStyle } from "@/lib/page-style";
import { DEFAULT_OPTIONS, normalizeOptions, type PageOptions } from "@/lib/page-options";
import { ImageUpload, PageOptionsFields } from "@/components/page-options-fields";

type P = { id: string; slug: string; title: string; description: string; logoUrl: string; isHome: boolean; theme: string; layout: string; accent: string; footer: string; customCss: string; domain: string; hasPassword?: boolean };
type G = { name: string; monitorIds: string[] };
type Form = { id?: string; title: string; slug: string; description: string; logoUrl: string; isHome: boolean; theme: string; layout: string; accent: string; footer: string; customCss: string; style?: PageStyle; options?: PageOptions; domain: string; hasPassword?: boolean; accessPassword?: string; clearPassword?: boolean; groups: G[] };
type Mon = { id: string; name: string; type: string };
const move = <T,>(a: T[], i: number, d: number) => { const b = [...a]; const j = i + d; if (j < 0 || j >= b.length) return b; [b[i], b[j]] = [b[j], b[i]]; return b; };
const THEMES = [["dark", "Dark"], ["midnight", "Midnight"], ["light", "Light"]], LAYOUTS = [["classic", "Classic"], ["compact", "Compact"], ["cards", "Cards"]];

export default function StatusPages() {
  const t = useT();
  const { data, reload } = useApi<P[]>("/api/status-pages");
  const { data: mons } = useApi<Mon[]>("/api/monitors");
  const [step, setStep] = useState<null | "pick">(null);
  const [f, setF] = useState<Form | null>(null);
  const [err, setErr] = useState("");
  const fromTemplate = (tp: StatusTemplate) => { setStep(null); setF({ title: "", slug: "", description: "", logoUrl: "", isHome: false, theme: tp.theme, layout: tp.layout, accent: tp.accent, footer: "", customCss: "", style: DEFAULT_STYLE, options: DEFAULT_OPTIONS, domain: "", groups: mons?.length ? autoGroups(tp, mons) : [{ name: Object.values(tp.groups)[0], monitorIds: [] }] }); };
  const edit = async (id: string) => { const p = await api<Form>(`/api/status-pages/${id}`); setF({ ...p, style: normalizeStyle(p.style), options: normalizeOptions(p.options) }); };
  const save = async (e: React.FormEvent) => { e.preventDefault(); setErr(""); try { await (f!.id ? api(`/api/status-pages/${f!.id}`, "PUT", f) : api("/api/status-pages", "POST", f)); setF(null); toast(t("Status page saved")); reload(); } catch (x) { setErr((x as Error).message); } };
  const setG = (gi: number, g: G) => setF({ ...f!, groups: f!.groups.map((x, i) => (i === gi ? g : x)) });
  const url = (slug: string) => `${window.location.origin}/status/${slug}`;
  return (
    <>
      <PageTitle title={t("Status pages")}><Button onClick={() => setStep("pick")}><Plus className="h-4 w-4" />{t("New page")}</Button></PageTitle>
      {step === "pick" && <Modal wide title={t("Choose a template")} onClose={() => setStep(null)}>
        <p className="mb-4 text-sm text-mute">{t("Pick a look — your monitors are sorted into groups automatically. Everything stays editable.")}</p>
        <div className="grid gap-4 sm:grid-cols-3">{STATUS_TEMPLATES.map((tp) => (
          <button key={tp.id} onClick={() => fromTemplate(tp)} className="rounded-xl border border-line bg-panel2 p-3 text-left transition hover:border-accent">
            <TemplateThumb theme={tp.theme} layout={tp.layout} accent={tp.accent} /><div className="mt-2 text-sm font-medium text-fg">{t(tp.name)}</div><div className="text-xs text-mute">{t(tp.desc)}</div></button>))}</div></Modal>}
      {f && <Modal wide title={f.id ? t("Edit status page") : t("New status page")} onClose={() => setF(null)}><form onSubmit={save} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Label>{t("Title")}<Input required autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={t("Acme Status")} /></Label>
          <Label>{t("URL slug")}<Input value={f.slug} placeholder={t("auto from title")} onChange={(e) => setF({ ...f, slug: e.target.value })} /></Label>
          <Label>{t("Description")}<Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Label>
          <div><Label>{t("Logo URL")}<Input value={f.logoUrl.startsWith("data:") ? "" : f.logoUrl} onChange={(e) => setF({ ...f, logoUrl: e.target.value })} placeholder={f.logoUrl.startsWith("data:") ? t("Uploaded image") : "https://…/logo.png"} /></Label>
            <div className="mt-1 flex items-center gap-3"><ImageUpload label={t("Upload an image")} onPick={(logoUrl) => setF({ ...f, logoUrl })} />{f.logoUrl && <button type="button" className="text-xs text-mute hover:text-bad" onClick={() => setF({ ...f, logoUrl: "" })}>{t("Remove")}</button>}</div></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Label>{t("Theme")}<Select value={f.theme} onChange={(e) => setF({ ...f, theme: e.target.value })}>{THEMES.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Label>
          <Label>{t("Layout")}<Select value={f.layout} onChange={(e) => setF({ ...f, layout: e.target.value })}>{LAYOUTS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Label>
          <Label>{t("Accent color")}<input type="color" value={f.accent} onChange={(e) => setF({ ...f, accent: e.target.value })} className="h-9 w-full cursor-pointer rounded-md border border-line bg-panel p-1" /></Label>
        </div>
        <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
          <div className="space-y-3 rounded-lg border border-line bg-panel2 p-4">
            <div className="text-sm font-medium text-fg">🎨 {t("Design")}</div>
            {(() => { const st = f.style ?? DEFAULT_STYLE; const ss = (p: Partial<PageStyle>) => setF({ ...f, style: { ...st, ...p } }); const opt = (k: keyof PageStyle, label: string, vals: [string, string][]) => (
              <Label>{t(label)}<Select value={String(st[k])} onChange={(e) => ss({ [k]: e.target.value } as Partial<PageStyle>)}>{vals.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Label>); return (<>
              <div className="grid grid-cols-2 gap-3">
                {opt("radius", "Corners", [["sharp", "Sharp"], ["rounded", "Rounded"], ["pill", "Very round"]])}
                {opt("font", "Font", [["sans", "Sans-serif"], ["serif", "Serif"], ["mono", "Monospace"]])}
                {opt("align", "Header", [["left", "Left"], ["center", "Centered"]])}
                {opt("logo", "Logo size", [["sm", "Small"], ["md", "Medium"], ["lg", "Large"]])}
                {opt("logoShape", "Logo shape", [["square", "Square"], ["rounded", "Rounded"], ["circle", "Circle"]])}
                <Label>{t("Background")}<div className="flex gap-2"><input type="color" value={st.bg || "#08090a"} onChange={(e) => ss({ bg: e.target.value })} className="h-9 w-12 cursor-pointer rounded-md border border-line bg-panel p-1" /><Button type="button" variant="ghost" onClick={() => ss({ bg: "" })}>{t("Theme default")}</Button></div></Label>
              </div>
              <label className="flex items-center gap-2 text-sm text-mute"><input type="checkbox" checked={st.showTitle} onChange={(e) => ss({ showTitle: e.target.checked })} />{t("Show the title next to the logo")}</label>
              <Button type="button" variant="ghost" onClick={() => setF({ ...f, style: DEFAULT_STYLE })}>{t("Reset design")}</Button></>); })()}
          </div>
          <PagePreview title={f.title} description={f.description} logoUrl={f.logoUrl} theme={f.theme} layout={f.layout} accent={f.accent} style={f.style ?? DEFAULT_STYLE} />
        </div>
        <PageOptionsFields value={f.options ?? DEFAULT_OPTIONS} onChange={(options) => setF({ ...f, options })} />
        <Label>{t("Custom domain")}<Input value={f.domain ?? ""} onChange={(e) => setF({ ...f, domain: e.target.value })} placeholder="status.example.com" /></Label>
        <Label>{t("Access password (private page)")}<Input type="password" autoComplete="new-password" value={f.accessPassword ?? ""} onChange={(e) => setF({ ...f, accessPassword: e.target.value, clearPassword: false })} placeholder={f.hasPassword ? t("Password set — type a new one to change it") : t("Leave empty for a public page")} /></Label>
        {f.hasPassword && !f.accessPassword && <label className="flex items-center gap-2 text-sm text-mute"><input type="checkbox" checked={!!f.clearPassword} onChange={(e) => setF({ ...f, clearPassword: e.target.checked })} />{t("Remove the password (make the page public)")}</label>}
        <Label>{t("Footer text")}<Input value={f.footer ?? ""} onChange={(e) => setF({ ...f, footer: e.target.value })} placeholder="© Acme Inc. · contact@acme.com" /></Label>
        <details className="text-sm text-mute"><summary className="cursor-pointer">{t("Custom CSS (advanced)")}</summary><Textarea className="mt-2" rows={4} value={f.customCss ?? ""} onChange={(e) => setF({ ...f, customCss: e.target.value })} placeholder="h1 { letter-spacing: .05em }" /></details>
        <label className="flex items-center gap-2 text-sm text-mute"><input type="checkbox" checked={f.isHome} onChange={(e) => setF({ ...f, isHome: e.target.checked })} />{t("Use as home page (")}<code>/</code>)</label>
        <div className="space-y-3">
          <div className="flex items-center justify-between"><span className="text-sm font-medium text-fg">{t("Groups & services")}</span>
            <Button type="button" variant="ghost" onClick={() => mons && setF({ ...f, groups: autoGroups(STATUS_TEMPLATES.find((tp) => tp.layout === f.layout) ?? STATUS_TEMPLATES[0], mons) })}><Wand2 className="h-4 w-4" />{t("Add all monitors")}</Button></div>
          {f.groups.map((g, gi) => (
            <div key={gi} className="rounded-lg border border-line bg-panel2 p-3">
              <div className="mb-2 flex gap-2"><Input value={g.name} onChange={(e) => setG(gi, { ...g, name: e.target.value })} />
                <Button type="button" variant="ghost" onClick={() => setF({ ...f, groups: move(f.groups, gi, -1) })}><ArrowUp className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" onClick={() => setF({ ...f, groups: move(f.groups, gi, 1) })}><ArrowDown className="h-4 w-4" /></Button>
                <Button type="button" variant="danger" onClick={() => setF({ ...f, groups: f.groups.filter((_, i) => i !== gi) })}><Trash2 className="h-4 w-4" /></Button></div>
              {g.monitorIds.map((id, mi) => (<div key={id} className="flex items-center justify-between rounded px-2 py-1.5 text-sm hover:bg-panel"><span>{mons?.find((m) => m.id === id)?.name ?? id}</span>
                <span className="flex gap-2 text-mute"><button type="button" onClick={() => setG(gi, { ...g, monitorIds: move(g.monitorIds, mi, -1) })}><ArrowUp className="h-3.5 w-3.5" /></button><button type="button" onClick={() => setG(gi, { ...g, monitorIds: move(g.monitorIds, mi, 1) })}><ArrowDown className="h-3.5 w-3.5" /></button><button type="button" onClick={() => setG(gi, { ...g, monitorIds: g.monitorIds.filter((x) => x !== id) })}><Trash2 className="h-3.5 w-3.5" /></button></span></div>))}
              <Select className="mt-2" value="" onChange={(e) => e.target.value && setG(gi, { ...g, monitorIds: [...g.monitorIds, e.target.value] })}>
                <option value="">{t("+ Add a monitor…")}</option>{mons?.filter((m) => !g.monitorIds.includes(m.id)).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>
            </div>))}
          <Button type="button" variant="ghost" onClick={() => setF({ ...f, groups: [...f.groups, { name: t("New group"), monitorIds: [] }] })}><Plus className="h-4 w-4" />{t("Add group")}</Button>
        </div>
        {err && <p className="text-sm text-bad">{err}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setF(null)}>{t("Cancel")}</Button><Button>{t("Save page")}</Button></div>
      </form></Modal>}
      <div className="grid gap-4 sm:grid-cols-2">
        {data?.length === 0 && <Card className="sm:col-span-2"><EmptyState icon="🖼️" title={t("No status page yet")}>{t("Start from a template: dark, light, midnight, compact or cards.")}</EmptyState></Card>}
        {data?.map((p) => (<Card key={p.id} className="p-4">
          <TemplateThumb theme={p.theme as "dark"} layout={p.layout} accent={p.accent} />
          <div className="mt-3 flex items-center justify-between"><div><div className="font-medium text-fg">{p.title}</div><div className="text-xs text-mute">/status/{p.slug}{p.isHome ? ` · ${t("home page")}` : ""}</div></div>
            <div className="flex gap-1.5">
              <Button safe variant="ghost" title={t("Copy link")} onClick={() => { navigator.clipboard.writeText(url(p.slug)); toast(t("Link copied")); }}><Copy className="h-4 w-4" /></Button>
              <a href={`/status/${p.slug}`} target="_blank"><Button safe variant="ghost" title={t("Open")}><ExternalLink className="h-4 w-4" /></Button></a>
              <Button variant="ghost" title={t("Duplicate")} onClick={async () => { await api(`/api/status-pages/${p.id}/duplicate`, "POST"); toast(t("Page duplicated")); reload(); }}><Files className="h-4 w-4" /></Button>
              <Button variant="ghost" onClick={() => edit(p.id)}>{t("Edit")}</Button>
              <Button variant="danger" onClick={async () => { if (confirm(t("Delete this page?"))) { await api(`/api/status-pages/${p.id}`, "DELETE"); toast(t("Page deleted")); reload(); } }}><Trash2 className="h-4 w-4" /></Button></div></div>
        </Card>))}
      </div>
    </>
  );
}
