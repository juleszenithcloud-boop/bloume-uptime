import nodemailer from "nodemailer";
import { eq } from "drizzle-orm";
import { db, channels, externalRefs } from "@/db";
import { and } from "drizzle-orm";
import { sendPushAll } from "./push";
import { jira, linear } from "./trackers";
import { hmacSign } from "./utils";

export type NotifyEvent = {
  kind: "down" | "up" | "ssl" | "test" | "digest";
  monitor: string; target?: string; message: string; at: number; url?: string; monitorId?: string; channelId?: string;
};
const COLORS = { down: 0xf31260, up: 0x3ecf8e, ssl: 0xf5a524, test: 0x7c83ff, digest: 0x7c83ff };
const TITLES = { down: "🔴 Monitor DOWN", up: "🟢 Monitor recovered", ssl: "🟠 SSL certificate expiring", test: "🧪 Test notification", digest: "📊 Weekly uptime digest" };

async function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
}

export async function sendToChannel(type: string, cfg: Record<string, string>, ev: NotifyEvent) {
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
        headers: { Title: title.replace(/[^\x20-\x7E]/g, "").trim() || "Bloume Uptime", Priority: ev.kind === "down" ? "high" : "default", Tags: ev.kind === "down" ? "rotating_light" : ev.kind === "up" ? "white_check_mark" : "bell" } });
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

export async function notifyAll(ev: NotifyEvent) {
  const rows = await db.select().from(channels).where(eq(channels.enabled, true));
  if (ev.kind === "down" || ev.kind === "up" || ev.kind === "ssl") void sendPushAll({ title: `${TITLES[ev.kind]}: ${ev.monitor}`, body: ev.message.slice(0, 200), tag: ev.monitorId ?? ev.monitor });
  await Promise.allSettled(rows.filter((c) => c.events.split(",").includes(ev.kind)).map(async (c) => {
    try { await sendToChannel(c.type, JSON.parse(c.config), { ...ev, channelId: c.id }); }
    catch (e) { console.error(`[notify] ${c.name} failed:`, (e as Error).message); }
  }));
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
