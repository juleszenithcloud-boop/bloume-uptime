"use client";
import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { Button, Card, Input, Label, PageTitle, Select } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { toast } from "@/components/overlay";
import { useT } from "@/components/lang";

type K = { id: string; name: string; prefix: string; createdAt: number; lastUsedAt: number | null };
type Sys = { version: string; node: string; uptimeSec: number; dbBytes: number; checks: number; monitors: number; retentionDays: number };
const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="mb-3 mt-8 text-sm font-semibold text-fg">{children}</h2>;

function TvCard() {
  const t = useT();
  const { data, reload } = useApi<{ token: string }>("/api/tv-token");
  const url = data?.token && typeof window !== "undefined" ? `${window.location.origin}/tv/${data.token}` : "";
  const act = async (action: string) => { await api("/api/tv-token", "POST", { action }); reload(); };
  return (
    <div className="space-y-3 text-sm">
      <p className="text-mute">{t("A full-screen, read-only wall display for your team's TV (auto-refresh). The secret link needs no login: treat it like a password.")}</p>
      {url && <code className="block break-all rounded-md bg-panel2 p-3 text-xs text-accent">{url}</code>}
      <div className="flex flex-wrap gap-2">
        {url && <Button type="button" variant="ghost" onClick={() => { navigator.clipboard.writeText(url); toast(t("Link copied")); }}>{t("Copy link")}</Button>}
        {url && <a href={url} target="_blank"><Button type="button" variant="ghost">{t("Open")}</Button></a>}
        <Button type="button" onClick={() => act("regenerate")}>{url ? t("Regenerate link") : t("Enable TV mode")}</Button>
        {url && <Button type="button" variant="danger" onClick={() => act("disable")}>{t("Disable")}</Button>}
      </div>
    </div>
  );
}

export default function Settings() {
  const t = useT();
  const { data: keys, reload } = useApi<K[]>("/api/api-keys");
  const [scope, setScope] = useState("full");
  const { data: sys } = useApi<Sys>("/api/system");
  const { data: st, reload: reloadSt } = useApi<{ autoIncidents: string; autoIncidentImpact: string; repeatMinutes: string; weeklyDigest: string }>("/api/settings");
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState("");
  const [acc, setAcc] = useState({ currentPassword: "", newPassword: "", email: "" });
  const file = useRef<HTMLInputElement>(null);
  const save = async (patch: object) => { await api("/api/settings", "PUT", patch); toast(t("Settings saved")); reloadSt(); };
  return (
    <>
      <PageTitle title={t("Settings")} />
      <H2>{t("Incidents")}</H2>
      <Card className="space-y-4 p-5">
        <label className="flex items-center justify-between gap-4 text-sm"><span><b className="text-fg">{t("Automatic incidents")}</b><br /><span className="text-mute">{t("Open a public incident when a monitor goes down and resolve it on recovery.")}</span></span>
          <input type="checkbox" className="h-4 w-4" checked={st?.autoIncidents === "true"} onChange={(e) => save({ autoIncidents: e.target.checked })} /></label>
        <Label>{t("Impact of automatic incidents")}<Select value={st?.autoIncidentImpact ?? "major"} onChange={(e) => save({ autoIncidentImpact: e.target.value })}><option value="minor">{t("Minor")}</option><option value="major">{t("Major")}</option><option value="critical">{t("Critical")}</option></Select></Label>
      </Card>

      <H2>{t("Alerts")}</H2>
      <Card className="space-y-4 p-5">
        <Label>{t("Repeat the alert while a monitor stays down")}<Select value={st?.repeatMinutes ?? "0"} onChange={(e) => save({ repeatMinutes: e.target.value })}>
          {[["0", "Never"], ["15", "Every 15 minutes"], ["60", "Every hour"], ["360", "Every 6 hours"], ["1440", "Every 24 hours"]].map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select></Label>
        <label className="flex items-center justify-between gap-4 text-sm"><span><b className="text-fg">{t("Weekly digest")}</b><br /><span className="text-mute">{t("Every Monday, send uptime stats to your email channels.")}</span></span>
          <input type="checkbox" className="h-4 w-4" checked={st?.weeklyDigest === "true"} onChange={(e) => save({ weeklyDigest: e.target.checked })} /></label>
      </Card>

      <H2>{t("Reports & branding")}</H2>
      <Card className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Label>{t("Brand name (reports)")}<Input defaultValue={(st as unknown as { brandName?: string })?.brandName} key={(st as unknown as { brandName?: string })?.brandName ?? "b"} onBlur={(e) => save({ brandName: e.target.value })} placeholder="Acme Inc." /></Label>
          <Label>{t("Logo URL (https, PNG or JPEG)")}<Input defaultValue={(st as unknown as { brandLogoUrl?: string })?.brandLogoUrl} key={(st as unknown as { brandLogoUrl?: string })?.brandLogoUrl ?? "l"} onBlur={(e) => save({ brandLogoUrl: e.target.value })} placeholder="https://…/logo.png" /></Label>
        </div>
        <label className="flex items-center justify-between gap-4 text-sm"><span><b className="text-fg">{t("Monthly PDF report")}</b><br /><span className="text-mute">{t("On the 1st of each month, email last month's availability report (PDF) to your email channels.")}</span></span>
          <input type="checkbox" className="h-4 w-4" checked={(st as unknown as { monthlyReport?: string })?.monthlyReport === "true"} onChange={(e) => save({ monthlyReport: e.target.checked })} /></label>
        <a href={`/api/reports/sla-pdf?month=${new Date().toISOString().slice(0, 7)}`}><Button type="button" variant="ghost"><Download className="h-4 w-4" />{t("Download PDF report (this month)")}</Button></a>
      </Card>

      <H2>{t("TV mode")}</H2>
      <Card className="p-5"><TvCard /></Card>

      <H2>{t("Account")}</H2>
      <Card className="p-5"><form className="grid gap-4 sm:grid-cols-3" onSubmit={async (e) => { e.preventDefault(); try { await api("/api/account", "PUT", acc); toast(t("Account updated")); setAcc({ currentPassword: "", newPassword: "", email: "" }); } catch (x) { toast((x as Error).message, false); } }}>
        <Label>{t("Current password")}<Input type="password" required value={acc.currentPassword} onChange={(e) => setAcc({ ...acc, currentPassword: e.target.value })} /></Label>
        <Label>{t("New password")}<Input type="password" minLength={8} value={acc.newPassword} onChange={(e) => setAcc({ ...acc, newPassword: e.target.value })} /></Label>
        <Label>{t("New email")}<Input type="email" value={acc.email} onChange={(e) => setAcc({ ...acc, email: e.target.value })} /></Label>
        <div className="sm:col-span-3"><Button>{t("Update account")}</Button></div></form></Card>

      <H2>{t("API keys")}</H2>
      <p className="mb-3 text-sm text-mute">{t("Use")} <code>{t("Authorization: Bearer bu_live_…")}</code> {t("on the admin API. Keys are hashed and shown only once.")}</p>
      <Card className="mb-3 p-4"><form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await api<{ key: string }>("/api/api-keys", "POST", { name, scope }); setFresh(r.key); setName(""); reload(); }}>
        <Input required placeholder={t("Key name")} value={name} onChange={(e) => setName(e.target.value)} /><Select className="w-44" value={scope} onChange={(e) => setScope(e.target.value)}><option value="full">{t("Full access")}</option><option value="read">{t("Read only")}</option></Select><Button>{t("Generate")}</Button></form>
        {fresh && <p className="mt-3 break-all text-sm">{t("Copy now:")} <code className="text-ok">{fresh}</code></p>}</Card>
      <Card>
        {keys?.length === 0 && <p className="p-4 text-sm text-mute">{t("No API keys.")}</p>}
        {keys?.map((k) => (<div key={k.id} className="flex items-center justify-between border-b border-line px-4 py-3 text-sm last:border-0">
          <div><span className="text-fg">{k.name}</span> <code className="text-xs text-mute">{k.prefix}…</code><div className="text-xs text-mute">{t("Last used:")} {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : t("never")}</div></div>
          {(k as { scope?: string }).scope === "read" && <span className="ml-auto mr-3 text-xs text-mute">{t("Read only")}</span>}<Button variant="danger" onClick={async () => { await api(`/api/api-keys/${k.id}`, "DELETE"); reload(); }}>{t("Revoke")}</Button></div>))}
      </Card>
      <Card className="mt-3 p-4"><div className="mb-2 text-xs text-mute">{t("Example")}</div><code className="block overflow-x-auto whitespace-pre rounded-md bg-panel2 p-3 text-xs text-accent">{`curl -H "Authorization: Bearer bu_live_xxx" \\\n  ${typeof window !== "undefined" ? window.location.origin : ""}/api/monitors\n# Prometheus metrics: GET /api/metrics`}</code></Card>

      <H2>{t("Data")}</H2>
      <Card className="flex flex-wrap gap-3 p-5">
        <a href="/api/export"><Button variant="ghost" type="button"><Download className="h-4 w-4" />{t("Export config (JSON)")}</Button></a>
        <Button variant="ghost" type="button" onClick={async () => { try { await api("/api/backup", "POST"); toast(t("Backup sent to S3")); } catch (e) { toast((e as Error).message, false); } }}>{t("Back up to S3 now")}</Button>
        <a href={`/api/reports/sla?month=${new Date().toISOString().slice(0, 7)}`}><Button variant="ghost" type="button"><Download className="h-4 w-4" />{t("SLA report (CSV, this month)")}</Button></a>
        <a href="/api/backup"><Button variant="ghost" type="button"><Download className="h-4 w-4" />{t("Download DB backup")}</Button></a>
        <Button variant="ghost" type="button" onClick={() => file.current?.click()}><Upload className="h-4 w-4" />{t("Import config")}</Button>
        <input ref={file} type="file" accept="application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const r = await api<{ monitors: number; statusPages: number }>("/api/import", "POST", JSON.parse(await f.text())); toast(t("Imported {m} monitors, {p} pages", { m: r.monitors, p: r.statusPages })); } catch (x) { toast((x as Error).message, false); } e.target.value = ""; }} />
      </Card>

      <H2>{t("System")}</H2>
      <Card className="grid grid-cols-2 gap-4 p-5 text-sm sm:grid-cols-3">
        {sys && ([["Version", sys.version], ["Node", sys.node], ["Uptime", `${Math.floor(sys.uptimeSec / 3600)}h ${Math.floor((sys.uptimeSec % 3600) / 60)}m`], ["Database", `${(sys.dbBytes / 1048576).toFixed(2)} MB`], ["Checks stored", String(sys.checks)], ["Retention", t("{n} days", { n: sys.retentionDays })]] as const).map(([k, v]) => <div key={k}><div className="text-xs text-mute">{t(k)}</div><div className="font-medium text-fg">{v}</div></div>)}
      </Card>
    </>
  );
}
