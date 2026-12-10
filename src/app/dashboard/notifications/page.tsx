"use client";
import { useState } from "react";
import { Button, Card, Input, Label, PageTitle, Select } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { toast } from "@/components/overlay";
import { useT } from "@/components/lang";

type C = { id: string; name: string; type: string; enabled: boolean };
const FIELDS: Record<string, [string, string][]> = {
  discord: [["url", "Webhook URL"]], slack: [["url", "Webhook URL"]], webhook: [["url", "URL"], ["secret", "HMAC secret (optional)"]],
  telegram: [["token", "Bot token"], ["chatId", "Chat ID"]], ntfy: [["url", "Topic URL (https://ntfy.sh/my-topic)"]],
  email: [["host", "SMTP host"], ["port", "Port"], ["user", "Username"], ["pass", "Password"], ["from", "From"], ["to", "To"]],
};
export default function Notifications() {
  const t = useT();
  const { data, reload } = useApi<C[]>("/api/notifications");
  const [type, setType] = useState("discord");
  const [name, setName] = useState("");
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [evs, setEvs] = useState<string[]>(["down", "up", "ssl"]);
  async function add(e: React.FormEvent) { e.preventDefault(); setMsg(""); try { await api("/api/notifications", "POST", { name, type, config: cfg, events: evs }); setName(""); setCfg({}); reload(); } catch (x) { setMsg((x as Error).message); } }
  return (
    <>
      <PageTitle title={t("Notifications")} />
      <Card className="mb-6 p-5"><form onSubmit={add} className="grid gap-4 sm:grid-cols-2">
        <Label>{t("Name")}<Input required value={name} onChange={(e) => setName(e.target.value)} /></Label>
        <Label>{t("Type")}<Select value={type} onChange={(e) => { setType(e.target.value); setCfg({}); }}><option value="discord">{t("Discord")}</option><option value="slack">{t("Slack")}</option><option value="webhook">{t("Webhook (HMAC signed)")}</option><option value="telegram">{t("Telegram")}</option><option value="ntfy">{t("ntfy")}</option><option value="email">{t("Email (SMTP)")}</option></Select></Label>
        {FIELDS[type].map(([k, l]) => <Label key={k}>{t(l)}<Input type={k === "pass" || k === "token" ? "password" : "text"} value={cfg[k] ?? ""} onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })} /></Label>)}
        <div className="flex flex-wrap items-center gap-4 text-sm text-mute sm:col-span-2"><span>{t("Send alerts for:")}</span>{(["down", "up", "ssl"] as const).map((e) => (<label key={e} className="flex items-center gap-1.5"><input type="checkbox" checked={evs.includes(e)} onChange={(x) => setEvs(x.target.checked ? [...evs, e] : evs.filter((y) => y !== e))} />{t(e === "down" ? "Down" : e === "up" ? "Recovery" : "SSL expiry")}</label>))}</div>
        {msg && <p className="text-sm text-bad sm:col-span-2">{msg}</p>}<div><Button>{t("Add channel")}</Button></div>
      </form></Card>
      <Card>
        {data?.length === 0 && <p className="p-6 text-sm text-mute">{t("No channels configured.")}</p>}
        {data?.map((c) => (<div key={c.id} className="flex items-center justify-between border-b border-line px-4 py-3 last:border-0">
          <div className="text-sm"><span className="font-medium text-fg">{c.name}</span> <span className="text-xs text-mute">{c.type}{c.enabled ? "" : " · disabled"}</span></div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={async () => { try { await api(`/api/notifications/${c.id}/test`, "POST"); toast(t("Test notification sent")); } catch (x) { toast((x as Error).message, false); } }}>{t("Test")}</Button>
            <Button variant="ghost" onClick={async () => { await api(`/api/notifications/${c.id}`, "PATCH", { enabled: !c.enabled }); reload(); }}>{c.enabled ? t("Disable") : t("Enable")}</Button>
            <Button variant="danger" onClick={async () => { await api(`/api/notifications/${c.id}`, "DELETE"); reload(); }}>{t("Delete")}</Button></div></div>))}
      </Card>
      {msg && <p className="mt-3 text-sm text-mute">{msg}</p>}
    </>
  );
}
