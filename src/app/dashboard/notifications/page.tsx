"use client";
import { useState } from "react";
import { Button, Card, Input, Label, PageTitle, Select } from "@/components/ui";
import { api, useApi } from "@/components/client-api";
import { toast } from "@/components/overlay";
import { useT } from "@/components/lang";
import { ChannelRules, DeliveryCard, EVENT_LABELS, RotationCard, type Channel } from "@/components/alert-settings";

type C = { id: string; name: string; type: string; enabled: boolean };
const FIELDS: Record<string, [string, string][]> = {
  teams: [["url", "Webhook URL"]], mattermost: [["url", "Webhook URL"]], googlechat: [["url", "Webhook URL"]],
  gotify: [["url", "Server URL"], ["token", "Application token"]], pushover: [["token", "Application token"], ["user", "User key"]],
  matrix: [["url", "Homeserver URL"], ["token", "Access token"], ["room", "Room ID (!abc:matrix.org)"]],
  discord: [["url", "Webhook URL"]], slack: [["url", "Webhook URL"]], webhook: [["url", "URL"], ["secret", "HMAC secret (optional)"]],
  sms: [["accountSid", "Twilio Account SID"], ["authToken", "Twilio Auth Token"], ["from", "From number (+1555…)"], ["to", "To number (+33…)"]],
  call: [["accountSid", "Twilio Account SID"], ["authToken", "Twilio Auth Token"], ["from", "From number (+1555…)"], ["to", "To number (+33…)"]],
  pagerduty: [["routingKey", "PagerDuty routing key (Events API v2)"]], opsgenie: [["apiKey", "Opsgenie API key"], ["region", "Region (us or eu)"]],
  jira: [["domain", "Jira domain (acme.atlassian.net)"], ["email", "Atlassian account email"], ["token", "Jira API token"], ["project", "Project key (e.g. OPS)"], ["issueType", "Issue type (default: Task)"]],
  linear: [["token", "Linear API key"], ["team", "Team key (e.g. ENG) or ID"]],
  github: [["token", "GitHub token (issues: write)"], ["repo", "Repository (owner/name)"], ["label", "Issue label (optional)"]],
  telegram: [["token", "Bot token"], ["chatId", "Chat ID"]], ntfy: [["url", "Topic URL (https://ntfy.sh/my-topic)"], ["token", "Access token (optional)"]],
  email: [["host", "SMTP host"], ["port", "Port"], ["user", "Username"], ["pass", "Password"], ["from", "From"], ["to", "To"]],
};
function b64(s: string) { const p = "=".repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); }

function PushCard() {
  const t = useT();
  const { data, reload } = useApi<{ publicKey: string; subscriptions: number }>("/api/push-sub");
  const enable = async () => {
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error(t("Push is not supported by this browser (HTTPS or localhost required)"));
      const reg = await navigator.serviceWorker.register("/sw.js");
      if ((await Notification.requestPermission()) !== "granted") throw new Error(t("Notification permission denied"));
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(data!.publicKey) });
      await api("/api/push-sub", "POST", sub.toJSON()); toast(t("Push enabled on this device")); reload();
    } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <Card className="mt-6 p-5">
      <div className="mb-1 font-medium text-fg">🔔 {t("Push notifications (this device)")}</div>
      <p className="mb-3 text-sm text-mute">{t("Get an alert on your phone or desktop when a monitor goes down or recovers. Install the app (PWA) for the best experience on mobile. Requires HTTPS (or localhost).")} · {t("{n} device(s) subscribed", { n: data?.subscriptions ?? 0 })}</p>
      <div className="flex gap-2"><Button disabled={!data} onClick={enable}>{t("Enable on this device")}</Button>
        <Button variant="ghost" onClick={async () => { try { const r = await api<{ sent: number }>("/api/push-sub/test", "POST"); toast(t("Test sent to {n} device(s)", { n: r.sent })); } catch (e) { toast((e as Error).message, false); } }}>{t("Send test")}</Button></div>
    </Card>
  );
}

function EscalationCard({ channels }: { channels: C[] }) {
  const t = useT();
  const { data, reload } = useApi<{ channelId: string; afterMin: number }[]>("/api/escalation");
  const [steps, setSteps] = useState<{ channelId: string; afterMin: number }[] | null>(null);
  const cur = steps ?? data ?? [];
  const save = async () => { try { await api("/api/escalation", "PUT", { steps: cur }); toast(t("Escalation policy saved")); setSteps(null); reload(); } catch (e) { toast((e as Error).message, false); } };
  return (
    <Card className="mt-6 p-5">
      <div className="mb-1 font-medium text-fg">🚨 {t("Escalation policy")}</div>
      <p className="mb-3 text-sm text-mute">{t("All enabled channels are alerted immediately. If nobody acknowledges the outage, these channels are notified in turn. Alerts contain an acknowledge link; you can also acknowledge from the overview.")}</p>
      {cur.map((s, i) => (
        <div key={i} className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-mute">{t("After")}</span>
          <Input type="number" min={1} className="w-24" value={s.afterMin} onChange={(e) => setSteps(cur.map((x, j) => (j === i ? { ...x, afterMin: Number(e.target.value) } : x)))} />
          <span className="text-mute">{t("min without acknowledgement, notify")}</span>
          <Select className="w-56" value={s.channelId} onChange={(e) => setSteps(cur.map((x, j) => (j === i ? { ...x, channelId: e.target.value } : x)))}>{channels.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.type})</option>)}</Select>
          <Button variant="danger" type="button" onClick={() => setSteps(cur.filter((_, j) => j !== i))}>✕</Button>
        </div>))}
      <div className="flex gap-2"><Button variant="ghost" type="button" disabled={!channels.length} onClick={() => setSteps([...cur, { channelId: channels[0].id, afterMin: (cur.at(-1)?.afterMin ?? 0) + 10 }])}>{t("Add level")}</Button>
        <Button type="button" disabled={steps === null} onClick={save}>{t("Save")}</Button></div>
    </Card>
  );
}

export default function Notifications() {
  const t = useT();
  const { data, reload } = useApi<Channel[]>("/api/notifications");
  const [rules, setRules] = useState<Channel | null>(null);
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
        <Label>{t("Type")}<Select value={type} onChange={(e) => { setType(e.target.value); setCfg({}); }}><option value="discord">{t("Discord")}</option><option value="slack">{t("Slack")}</option><option value="webhook">{t("Webhook (HMAC signed)")}</option><option value="telegram">{t("Telegram")}</option><option value="ntfy">{t("ntfy")}</option><option value="email">{t("Email (SMTP)")}</option><option value="sms">SMS (Twilio)</option><option value="call">{t("Voice call (Twilio)")}</option><option value="pagerduty">PagerDuty</option><option value="opsgenie">Opsgenie</option><option value="github">{t("GitHub issues")}</option><option value="jira">Jira</option><option value="linear">Linear</option><option value="teams">Microsoft Teams</option><option value="mattermost">Mattermost</option><option value="googlechat">Google Chat</option><option value="gotify">Gotify</option><option value="pushover">Pushover</option><option value="matrix">Matrix</option></Select></Label>
        {FIELDS[type].map(([k, l]) => <Label key={k}>{t(l)}<Input type={k === "pass" || k === "token" || k === "authToken" || k === "apiKey" || k === "routingKey" ? "password" : "text"} value={cfg[k] ?? ""} onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })} /></Label>)}
        <div className="flex flex-wrap items-center gap-4 text-sm text-mute sm:col-span-2"><span>{t("Send alerts for:")}</span>{EVENT_LABELS.map(([e, l]) => (<label key={e} className="flex items-center gap-1.5"><input type="checkbox" checked={evs.includes(e)} onChange={(x) => setEvs(x.target.checked ? [...evs, e] : evs.filter((y) => y !== e))} />{t(l)}</label>))}</div>
        {msg && <p className="text-sm text-bad sm:col-span-2">{msg}</p>}<div><Button>{t("Add channel")}</Button></div>
      </form></Card>
      <Card>
        {data?.length === 0 && <p className="p-6 text-sm text-mute">{t("No channels configured.")}</p>}
        {data?.map((c) => (<div key={c.id} className="flex items-center justify-between border-b border-line px-4 py-3 last:border-0">
          <div className="text-sm"><span className="font-medium text-fg">{c.name}</span> <span className="text-xs text-mute">{c.type}{c.enabled ? "" : " · disabled"}</span></div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setRules(c)}>{t("Rules")}</Button>
            <Button variant="ghost" onClick={async () => { try { await api(`/api/notifications/${c.id}/test`, "POST"); toast(t("Test notification sent")); } catch (x) { toast((x as Error).message, false); } }}>{t("Test")}</Button>
            <Button variant="ghost" onClick={async () => { await api(`/api/notifications/${c.id}`, "PATCH", { enabled: !c.enabled }); reload(); }}>{c.enabled ? t("Disable") : t("Enable")}</Button>
            <Button variant="danger" onClick={async () => { await api(`/api/notifications/${c.id}`, "DELETE"); reload(); }}>{t("Delete")}</Button></div></div>))}
      </Card>
      {rules && <ChannelRules channel={rules} onClose={() => setRules(null)} onSaved={reload} />}
      <RotationCard channels={data ?? []} />
      <DeliveryCard />
      <PushCard />
      <EscalationCard channels={data ?? []} />
      {msg && <p className="mt-3 text-sm text-mute">{msg}</p>}
    </>
  );
}
