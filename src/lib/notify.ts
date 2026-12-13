import nodemailer from "nodemailer";
import { eq } from "drizzle-orm";
import { db, channels, externalRefs, monitors, deliveries } from "@/db";
import { TRACKERS, covers, isQuiet, normalizeChannelOptions, normalizeOnCall, onDuty, renderTemplate } from "./alert-rules";
import { getSetting } from "./settings";
import { and } from "drizzle-orm";
import { sendPushAll } from "./push";
import { jira, linear } from "./trackers";
import { hmacSign } from "./utils";

export type NotifyEvent = {
  kind: "down" | "up" | "ssl" | "slow" | "change" | "test" | "digest";
  monitor: string; target?: string; message: string; at: number; url?: string; monitorId?: string; channelId?: string;
};
const COLORS = { down: 0xf31260, up: 0x3ecf8e, ssl: 0xf5a524, slow: 0xf5a524, change: 0x7c83ff, test: 0x7c83ff, digest: 0x7c83ff };
const TITLES = { down: "🔴 Monitor DOWN", up: "🟢 Monitor recovered", ssl: "🟠 SSL certificate expiring", slow: "🐢 Slow response", change: "🔁 Change detected", test: "🧪 Test notification", digest: "📊 Weekly uptime digest" };

async function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
}

export async function sendToChannel(type: string, cfg: Record<string, string>, ev: NotifyEvent) {
  // a slowness alert would open a ticket that nothing ever closes
  if ((ev.kind === "slow" || ev.kind === "change") && TRACKERS.includes(type)) return;
  const title = `${TITLES[ev.kind]}: ${ev.monitor}`;
  switch (type) {
    case "discord":
      return post(cfg.url, { username: "Bloume Uptime", embeds: [{
        title, description: ev.message, color: COLORS[ev.kind], timestamp: new Date(ev.at).toISOString(),
        fields: ev.target ? [{ name: "Target", value: ev.target, inline: true }] : [], footer: { text: "Bloume Uptime" } }] });
    case "slack":
      return post(cfg.url, { text: title, blocks: [
        { type: "section", text: { type: "mrkdwn", text: `*${title}*\n${ev.message}${ev.target ? `\n\`${ev.target}\`` : ""}` } }] });
    case "webhook": {
      const body = JSON.stringify({ event: ev.kind, monitor: ev.monitor, target: ev.target, message: ev.message, timestamp: new Date(ev.at).toISOString() });
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (cfg.secret) headers["x-bloume-signature"] = "sha256=" + hmacSign(cfg.secret, body);
      const r = await fetch(cfg.url, { method: "POST", headers, body, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return;
    }
    case "email": {
      const t = nodemailer.createTransport({
        host: cfg.host, port: Number(cfg.port) || 587, secure: cfg.secure === "true" || cfg.port === "465",
        auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
      });
      await t.sendMail({ from: cfg.from, to: cfg.to, subject: title, text: `${ev.message}\n${ev.target ?? ""}\n${new Date(ev.at).toISOString()}` });
      return;
    }
    case "telegram": {
      const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return post(`https://api.telegram.org/bot${cfg.token}/sendMessage`, { chat_id: cfg.chatId, parse_mode: "HTML", text: `<b>${esc(title)}</b>\n${esc(ev.message)}${ev.target ? `\n<code>${esc(ev.target)}</code>` : ""}` });
    }
    case "ntfy": {
      const r = await fetch(cfg.url, { method: "POST", body: `${ev.message}${ev.target ? `\n${ev.target}` : ""}`, signal: AbortSignal.timeout(10000),
        headers: { ...(cfg.token ? { authorization: `Bearer ${cfg.token}` } : {}), Title: title.replace(/[^\x20-\x7E]/g, "").trim() || "Bloume Uptime", Priority: ev.kind === "down" ? "high" : "default", Tags: ev.kind === "down" ? "rotating_light" : ev.kind === "up" ? "white_check_mark" : "bell" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return;
    }
    case "mattermost": case "googlechat":
      return post(cfg.url, { text: `*${title}*\n${ev.message}${ev.target ? `\n${ev.target}` : ""}` });
    case "teams":
      return post(cfg.url, { type: "message", attachments: [{ contentType: "application/vnd.microsoft.card.adaptive", content: { type: "AdaptiveCard", version: "1.4",
        body: [{ type: "TextBlock", text: title, weight: "Bolder", wrap: true }, { type: "TextBlock", text: ev.message, wrap: true }, ...(ev.target ? [{ type: "TextBlock", text: ev.target, isSubtle: true, wrap: true }] : [])] } }] });
    case "gotify":
      return post(`${cfg.url.replace(/\/+$/, "")}/message`, { title, message: `${ev.message}${ev.target ? `\n${ev.target}` : ""}`, priority: ev.kind === "down" ? 8 : 4 }, { "x-gotify-key": cfg.token });
    case "pushover":
      return post("https://api.pushover.net/1/messages.json", { token: cfg.token, user: cfg.user, title: title.slice(0, 250), message: `${ev.message}\n${ev.target ?? ""}`.slice(0, 1024), priority: ev.kind === "down" ? 1 : 0 });
    case "matrix": {
      const r = await fetch(`${cfg.url.replace(/\/+$/, "")}/_matrix/client/v3/rooms/${encodeURIComponent(cfg.room)}/send/m.room.message/${crypto.randomUUID()}`, { method: "PUT", signal: AbortSignal.timeout(10000),
        headers: { "content-type": "application/json", authorization: `Bearer ${cfg.token}` }, body: JSON.stringify({ msgtype: "m.text", body: `${title}\n${ev.message}${ev.target ? `\n${ev.target}` : ""}` }) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return;
    }
    case "sms": case "call": {
      const base = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.accountSid)}`;
      const text = `${TITLES[ev.kind]}: ${ev.monitor}. ${ev.message}`.replace(/\s+/g, " ").slice(0, type === "sms" ? 300 : 200);
      const form = new URLSearchParams({ To: cfg.to, From: cfg.from });
      if (type === "sms") form.set("Body", text);
      else form.set("Twiml", `<Response><Say>${text.replace(/&/g, "and").replace(/[<>]/g, " ")}</Say></Response>`);
      const r = await fetch(`${base}/${type === "sms" ? "Messages" : "Calls"}.json`, { method: "POST", signal: AbortSignal.timeout(15000),
        headers: { "content-type": "application/x-www-form-urlencoded", authorization: "Basic " + Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString("base64") }, body: form });
      if (!r.ok) throw new Error(`Twilio HTTP ${r.status}`);
      return;
    }
    case "pagerduty":
      return post("https://events.pagerduty.com/v2/enqueue", { routing_key: cfg.routingKey, event_action: ev.kind === "up" ? "resolve" : "trigger", dedup_key: `bloume-${ev.monitorId ?? ev.monitor}`,
        payload: { summary: `${ev.monitor}: ${ev.message}`.slice(0, 1000), source: ev.target || "bloume-uptime", severity: ev.kind === "down" ? "critical" : ev.kind === "ssl" ? "warning" : "info", timestamp: new Date(ev.at).toISOString() } });
    case "opsgenie": {
      const host = cfg.region === "eu" ? "api.eu.opsgenie.com" : "api.opsgenie.com";
      const alias = `bloume-${ev.monitorId ?? ev.monitor}`;
      const headers = { authorization: `GenieKey ${cfg.apiKey}` };
      if (ev.kind === "up") { const r = await fetch(`https://${host}/v2/alerts/${encodeURIComponent(alias)}/close?identifierType=alias`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: "{}", signal: AbortSignal.timeout(10000) }); if (!r.ok && r.status !== 404) throw new Error(`HTTP ${r.status}`); return; }
      return post(`https://${host}/v2/alerts`, { message: `${ev.monitor} is ${ev.kind === "down" ? "DOWN" : ev.kind}`.slice(0, 130), alias, description: `${ev.message}\n${ev.target ?? ""}`, priority: ev.kind === "down" ? "P2" : "P4", source: "bloume-uptime" }, headers);
    }
    case "jira": return jira(cfg, ev);
    case "linear": return linear(cfg, ev);
    case "github": {
      const api = `https://api.github.com/repos/${cfg.repo}`;
      const headers = { authorization: `Bearer ${cfg.token}`, accept: "application/vnd.github+json", "user-agent": "bloume-uptime", "x-github-api-version": "2022-11-28" };
      if (ev.kind === "test") { const r = await fetch(api, { headers, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(`GitHub HTTP ${r.status}`); return; }
      const mid = ev.monitorId ?? ev.monitor;
      if (ev.kind === "down") {
        const r = await fetch(`${api}/issues`, { method: "POST", headers: { ...headers, "content-type": "application/json" }, signal: AbortSignal.timeout(10000),
          body: JSON.stringify({ title: `🔴 ${ev.monitor} is down`, body: `${ev.message}\n\nTarget: ${ev.target ?? "-"}\nDetected: ${new Date(ev.at).toISOString()}`, labels: cfg.label ? [cfg.label] : ["incident"] }) });
        if (!r.ok) throw new Error(`GitHub HTTP ${r.status}`);
        const issue = (await r.json()) as { number?: number };
        if (issue.number && ev.channelId) await db.insert(externalRefs).values({ channelId: ev.channelId, monitorId: mid, ref: String(issue.number) });
      } else if (ev.kind === "up" && ev.channelId) {
        const refs = await db.select().from(externalRefs).where(and(eq(externalRefs.channelId, ev.channelId), eq(externalRefs.monitorId, mid)));
        for (const ref of refs) {
          await fetch(`${api}/issues/${ref.ref}/comments`, { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ body: `✅ Recovered at ${new Date(ev.at).toISOString()}` }), signal: AbortSignal.timeout(10000) });
          await fetch(`${api}/issues/${ref.ref}`, { method: "PATCH", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ state: "closed" }), signal: AbortSignal.timeout(10000) });
          await db.delete(externalRefs).where(eq(externalRefs.id, ref.id));
        }
      }
      return;
    }
    default: throw new Error(`Unknown channel type ${type}`);
  }
}

type Channel = typeof channels.$inferSelect;
const retryDelays = () => (process.env.NOTIFY_RETRY_MS ?? "2000,10000").split(",").filter(Boolean).map(Number);

/** Send to one channel, retrying failures, and keep a trace in the delivery history. Never throws. */
export async function deliver(c: Channel, ev: NotifyEvent): Promise<boolean> {
  if ((ev.kind === "slow" || ev.kind === "change") && TRACKERS.includes(c.type)) return true;
  // a ticket may already exist when the call fails, so trackers are not retried (except the deduplicated ones)
  const delays = ["github", "jira", "linear"].includes(c.type) ? [] : retryDelays();
  const opts = normalizeChannelOptions(c.options);
  const message = opts.template && ev.kind !== "test" ? renderTemplate(opts.template, { monitor: ev.monitor, status: ev.kind, message: ev.message, target: ev.target ?? "", time: new Date(ev.at).toISOString() }) : ev.message;
  let error = "", attempts = 0;
  for (;;) {
    attempts++;
    try { await sendToChannel(c.type, JSON.parse(c.config), { ...ev, message, channelId: c.id }); error = ""; break; }
    catch (e) {
      error = (e as Error).message.slice(0, 300) || "failed";
      if (attempts > delays.length) break;
      await new Promise((r) => setTimeout(r, delays[attempts - 1]));
    }
  }
  if (error) console.error(`[notify] ${c.name} failed:`, error);
  await db.insert(deliveries).values({ channelId: c.id, channelName: c.name, kind: ev.kind, monitor: ev.monitor, ok: !error, error, attempts, ts: Date.now() }).catch(() => {});
  return !error;
}

type Pending = { channel: Channel; events: NotifyEvent[]; timer: ReturnType<typeof setTimeout> };
const g = globalThis as unknown as { __buGroups?: Map<string, Pending> };
const groups = (g.__buGroups ??= new Map<string, Pending>());

/** Send what is waiting for a channel: one outage as is, several as a single summary. */
export async function flushGroup(channelId: string) {
  const p = groups.get(channelId);
  if (!p) return;
  groups.delete(channelId);
  clearTimeout(p.timer);
  const list = p.events;
  await deliver(p.channel, list.length === 1 ? list[0] : {
    kind: "down", monitor: `${list.length} monitors`, at: list[0].at, message: list.map((e) => `• ${e.monitor}: ${e.message}`).join("\n").slice(0, 1800),
  });
}

/** Deliver now, or hold outages for a few seconds so that simultaneous ones leave together. */
async function dispatch(c: Channel, ev: NotifyEvent) {
  const wait = Number(getSetting("groupSeconds")) * 1000;
  if (wait > 0 && !TRACKERS.includes(c.type)) {
    if (ev.kind === "down") {
      const p = groups.get(c.id);
      if (p) p.events.push(ev);
      else groups.set(c.id, { channel: c, events: [ev], timer: setTimeout(() => void flushGroup(c.id), wait) });
      return;
    }
    if (ev.kind === "up") await flushGroup(c.id); // the outage must arrive before its recovery
  }
  await deliver(c, ev);
}

export async function notifyAll(ev: NotifyEvent) {
  const rows = await db.select().from(channels).where(eq(channels.enabled, true));
  if (ev.kind === "down" || ev.kind === "up" || ev.kind === "ssl") void sendPushAll({ title: `${TITLES[ev.kind]}: ${ev.monitor}`, body: ev.message.slice(0, 200), tag: ev.monitorId ?? ev.monitor });
  const monitor = ev.monitorId ? (await db.select({ id: monitors.id, tags: monitors.tags }).from(monitors).where(eq(monitors.id, ev.monitorId)))[0] : undefined;
  const rotation = normalizeOnCall(getSetting("oncall"));
  const duty = onDuty(rotation);
  await Promise.allSettled(rows.filter((c) => {
    if (!c.events.split(",").includes(ev.kind)) return false;
    if (rotation.channelIds.includes(c.id) && c.id !== duty) return false;
    const o = normalizeChannelOptions(c.options);
    return covers(o, monitor) && (TRACKERS.includes(c.type) || !isQuiet(o));
  }).map((c) => dispatch(c, ev)));
}

/** Send an event to every enabled email channel regardless of per-channel event filters. */
export async function notifyEmailChannels(ev: NotifyEvent) {
  const rows = await db.select().from(channels).where(eq(channels.enabled, true));
  await Promise.allSettled(rows.filter((c) => c.type === "email").map((c) => sendToChannel(c.type, JSON.parse(c.config), ev)));
}

/** Email a file (e.g. the monthly PDF report) to every enabled email channel. */
export async function emailAttachmentToChannels(subject: string, text: string, attachment: { filename: string; content: Buffer; contentType: string }) {
  const rows = await db.select().from(channels).where(eq(channels.enabled, true));
  let sent = 0;
  for (const c of rows.filter((x) => x.type === "email")) {
    const cfg = JSON.parse(c.config) as Record<string, string>;
    try {
      const t = nodemailer.createTransport({ host: cfg.host, port: Number(cfg.port) || 587, secure: cfg.secure === "true" || cfg.port === "465", auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined });
      await t.sendMail({ from: cfg.from, to: cfg.to, subject, text, attachments: [attachment] }); sent++;
    } catch (e) { console.error("[report] email failed:", (e as Error).message); }
  }
  return sent;
}
