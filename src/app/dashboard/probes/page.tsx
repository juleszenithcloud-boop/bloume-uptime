"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Card, EmptyState, Input, Label, PageTitle } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { Modal, toast } from "@/components/overlay";
import { useT } from "@/components/lang";

type P = { id: string; name: string; region: string; lastSeen: number | null };
export default function Probes() {
  const t = useT();
  const { data, reload } = useApi<P[]>("/api/probes", 10000);
  const { data: st, reload: reloadSt } = useApi<{ hubRegion: string }>("/api/settings");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", region: "" });
  const [created, setCreated] = useState<{ token: string } | null>(null);
  const host = typeof window !== "undefined" ? window.location.origin : "";
  return (
    <>
      <PageTitle title={t("Remote probes")}><Button onClick={() => { setCreated(null); setOpen(true); }}><Plus className="h-4 w-4" />{t("Add probe")}</Button></PageTitle>
      <Card className="mb-6 p-5 text-sm">
        <p className="mb-3 text-mute">{t("Run the lightweight probe on servers in other regions. Monitors with \"Check from all locations\" are then voted by majority: a local network glitch no longer counts as an outage, and the status page shows each region.")}</p>
        <Label className="max-w-xs">{t("Name of this server's region")}<Input key={st?.hubRegion} defaultValue={st?.hubRegion} onBlur={async (e) => { if (e.target.value && e.target.value !== st?.hubRegion) { await api("/api/settings", "PUT", { hubRegion: e.target.value }); toast(t("Settings saved")); reloadSt(); } }} /></Label>
      </Card>
      {open && <Modal title={t("Add probe")} onClose={() => { setOpen(false); reload(); }}>
        {!created ? <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); try { setCreated(await api("/api/probes", "POST", f)); } catch (x) { toast((x as Error).message, false); } }}>
          <Label>{t("Name")}<Input required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="probe-fra-1" /></Label>
          <Label>{t("Region label (shown on the status page)")}<Input value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} placeholder="Frankfurt" /></Label>
          <div><Button>{t("Create probe")}</Button></div></form> : (
          <div className="space-y-3 text-sm"><p className="text-mute">{t("Copy this token now: it is shown only once.")}</p>
            <code className="block break-all rounded-md bg-panel2 p-3 text-xs text-ok">{created.token}</code>
            <p className="text-mute">{t("On the remote server (Node.js 18+):")}</p>
            <code className="block overflow-x-auto whitespace-pre rounded-md bg-panel2 p-3 text-xs text-accent">{`curl -fsSLO ${host}/probe.mjs\nHUB_URL=${host} PROBE_TOKEN=${created.token} node probe.mjs`}</code></div>)}
      </Modal>}
      <Card>
        {data?.length === 0 && <EmptyState icon="🌍" title={t("No probes yet")}>{t("Add a probe to check your services from another region.")}</EmptyState>}
        {data?.map((p) => { const online = !!p.lastSeen && Date.now() - p.lastSeen < 120000; return (
          <div key={p.id} className="flex items-center justify-between border-b border-line px-4 py-3 last:border-0">
            <div><div className="text-sm font-medium text-fg">{p.name} {p.region && <span className="text-xs text-mute">· {p.region}</span>}</div>
              <div className="text-xs text-mute">{p.lastSeen ? `${t("Last seen")} ${new Date(p.lastSeen).toLocaleString()}` : t("Never connected")}</div></div>
            <div className="flex items-center gap-3"><span className={`text-xs ${online ? "text-ok" : "text-mute"}`}>● {online ? t("online") : t("offline")}</span>
              <button className="text-mute hover:text-bad" onClick={async () => { if (confirm(t("Delete this probe?"))) { await api(`/api/probes/${p.id}`, "DELETE"); reload(); } }}><Trash2 className="h-4 w-4" /></button></div></div>); })}
      </Card>
    </>
  );
}
