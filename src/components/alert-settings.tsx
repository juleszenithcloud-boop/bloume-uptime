"use client";
import { useState } from "react";
import { Button, Card, Input, Label, Select, Textarea } from "./ui";
import { api, useApi } from "./client-api";
import { Modal, toast } from "./overlay";
import { useT } from "./lang";
import { normalizeChannelOptions, type ChannelOptions, type OnCall } from "@/lib/alert-rules";

export type Channel = { id: string; name: string; type: string; enabled: boolean; events: string; options: string };
export const EVENT_LABELS: [string, string][] = [["down", "Down"], ["up", "Recovery"], ["ssl", "SSL expiry"], ["slow", "Slow response"], ["change", "Certificate or content change"]];

/** Which alerts one channel receives, and how they are worded. */
export function ChannelRules({ channel, onClose, onSaved }: { channel: Channel; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const { data: mons } = useApi<{ id: string; name: string }[]>("/api/monitors");
  const [o, setO] = useState<ChannelOptions>(() => normalizeChannelOptions(channel.options));
  const [events, setEvents] = useState(() => channel.events.split(","));
  const [tags, setTags] = useState(o.tags.join(", "));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    // quiet hours are meant in the time zone of whoever sets them
    const options = { ...o, tags: tags.split(",").map((x) => x.trim()).filter(Boolean), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    try { await api("/api/notifications/" + channel.id, "PATCH", { events, options }); toast(t("Rules saved")); onSaved(); onClose(); } catch (x) { toast((x as Error).message, false); }
  };
  return (
    <Modal title={t("Rules for {name}", { name: channel.name })} onClose={onClose}><form onSubmit={save} className="space-y-4">
      <div className="flex flex-wrap gap-4 text-sm text-mute">{EVENT_LABELS.map(([v, l]) => <label key={v} className="flex items-center gap-1.5"><input type="checkbox" checked={events.includes(v)} onChange={(e) => setEvents(e.target.checked ? [...events, v] : events.filter((x) => x !== v))} />{t(l)}</label>)}</div>
      <div><div className="mb-1.5 text-xs font-medium text-mute">{t("Only these monitors (none selected = all)")}</div>
        <div className="max-h-32 space-y-1 overflow-y-auto rounded-md border border-line p-2">{mons?.map((m) => <label key={m.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={o.monitorIds.includes(m.id)} onChange={(e) => setO({ ...o, monitorIds: e.target.checked ? [...o.monitorIds, m.id] : o.monitorIds.filter((x) => x !== m.id) })} />{m.name}</label>)}</div></div>
      <Label>{t("…or monitors with these tags (comma separated)")}<Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="prod, api" /></Label>
      <div className="grid grid-cols-2 gap-3"><Label>{t("Quiet from")}<Input type="time" value={o.quietFrom} onChange={(e) => setO({ ...o, quietFrom: e.target.value })} /></Label>
        <Label>{t("Quiet until")}<Input type="time" value={o.quietTo} onChange={(e) => setO({ ...o, quietTo: e.target.value })} /></Label></div>
      <p className="text-xs text-mute">{t("During quiet hours nothing is sent to this channel, outages included. Escalation still applies.")}</p>
      <Label>{t("Message template (empty = default)")}<Textarea rows={3} value={o.template} onChange={(e) => setO({ ...o, template: e.target.value })} placeholder="{monitor} — {status}: {message} ({time})" /></Label>
      <p className="text-xs text-mute">{t("Variables:")} <code>{"{monitor} {status} {message} {target} {time}"}</code></p>
      <Button>{t("Save")}</Button>
    </form></Modal>
  );
}

export function RotationCard({ channels }: { channels: Channel[] }) {
  const t = useT();
  const { data, reload } = useApi<{ onCall: OnCall; onDuty: string | null; groupSeconds: number }>("/api/alert-rules");
  const [draft, setDraft] = useState<{ onCall: OnCall; groupSeconds: number } | null>(null);
  const cur = draft ?? data;
  if (!cur) return null;
  const c = cur.onCall;
  const set = (p: Partial<OnCall>) => setDraft({ groupSeconds: cur.groupSeconds, onCall: { ...c, ...p } });
  const duty = channels.find((x) => x.id === data?.onDuty);
  return (
    <Card className="mt-6 p-5">
      <div className="mb-1 font-medium text-fg">📅 {t("On-call rotation and grouping")}</div>
      <p className="mb-3 text-sm text-mute">{t("Channels in the rotation take turns: only the one on duty is alerted. Other channels are not affected.")}{duty && <> <b className="text-fg">{t("On duty now: {name}", { name: duty.name })}</b></>}</p>
      {c.channelIds.map((id, i) => (
        <div key={i} className="mb-2 flex gap-2"><Select className="w-64" value={id} onChange={(e) => set({ channelIds: c.channelIds.map((x, j) => (j === i ? e.target.value : x)) })}>{channels.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.type})</option>)}</Select>
          <Button type="button" variant="danger" onClick={() => set({ channelIds: c.channelIds.filter((_, j) => j !== i) })}>✕</Button></div>))}
      <Button type="button" variant="ghost" disabled={!channels.length} onClick={() => set({ channelIds: [...c.channelIds, channels[0].id] })}>{t("Add to the rotation")}</Button>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Label>{t("Shift length (days)")}<Input type="number" min={1} max={31} value={c.days} onChange={(e) => set({ days: Number(e.target.value) })} /></Label>
        <Label>{t("First shift starts")}<Input type="date" value={c.start} onChange={(e) => set({ start: e.target.value })} /></Label>
        <Label>{t("Group outages within (seconds, 0 = off)")}<Input type="number" min={0} max={300} value={cur.groupSeconds} onChange={(e) => setDraft({ onCall: c, groupSeconds: Number(e.target.value) })} /></Label>
      </div>
      <Button className="mt-3" type="button" disabled={!draft} onClick={async () => { try { await api("/api/alert-rules", "PUT", draft); setDraft(null); toast(t("Saved")); reload(); } catch (e) { toast((e as Error).message, false); } }}>{t("Save")}</Button>
    </Card>
  );
}

export function DeliveryCard() {
  const t = useT();
  const { data } = useApi<{ id: string; channelName: string; kind: string; monitor: string; ok: boolean; error: string; attempts: number; ts: number }[]>("/api/deliveries", 15000);
  return (
    <Card className="mt-6 p-5">
      <div className="mb-3 font-medium text-fg">📬 {t("Delivery history")}</div>
      {data?.length === 0 && <p className="text-sm text-mute">{t("Nothing sent yet.")}</p>}
      <div className="max-h-80 overflow-y-auto">{data?.map((d) => (
        <div key={d.id} className="flex flex-wrap items-baseline gap-x-3 border-b border-line py-1.5 text-sm last:border-0">
          <span className={d.ok ? "text-ok" : "text-bad"}>{d.ok ? "✓" : "✕"}</span><span className="font-medium text-fg">{d.channelName}</span><span className="text-mute">{d.monitor} · {d.kind}</span>
          {d.attempts > 1 && <span className="text-xs text-warn">{t("{n} attempts", { n: d.attempts })}</span>}{d.error && <span className="text-xs text-bad">{d.error}</span>}
          <span className="ml-auto text-xs text-mute">{new Date(d.ts).toLocaleString()}</span></div>))}</div>
    </Card>
  );
}
