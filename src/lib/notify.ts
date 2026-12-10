import nodemailer from "nodemailer";
import { eq } from "drizzle-orm";
import { db, channels } from "@/db";
import { hmacSign } from "./utils";

export type NotifyEvent = {
  kind: "down" | "up" | "ssl" | "test" | "digest";
  monitor: string; target?: string; message: string; at: number; url?: string;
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
    default: throw new Error(`Unknown channel type ${type}`);
  }
}

export async function notifyAll(ev: NotifyEvent) {
  const rows = await db.select().from(channels).where(eq(channels.enabled, true));
  await Promise.allSettled(rows.filter((c) => c.events.split(",").includes(ev.kind)).map(async (c) => {
    try { await sendToChannel(c.type, JSON.parse(c.config), ev); }
    catch (e) { console.error(`[notify] ${c.name} failed:`, (e as Error).message); }
  }));
}

/** Send an event to every enabled email channel regardless of per-channel event filters. */
export async function notifyEmailChannels(ev: NotifyEvent) {
  const rows = await db.select().from(channels).where(eq(channels.enabled, true));
  await Promise.allSettled(rows.filter((c) => c.type === "email").map((c) => sendToChannel(c.type, JSON.parse(c.config), ev)));
}
