// Pure alert routing rules (safe to import on the client).
export type ChannelOptions = { monitorIds: string[]; tags: string[]; quietFrom: string; quietTo: string; timeZone: string; template: string };
export type OnCall = { channelIds: string[]; days: number; start: string };
/** Channels that open tickets or incidents: they need every event, one by one, to close what they opened. */
export const TRACKERS = ["pagerduty", "opsgenie", "github", "jira", "linear"];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const strings = (v: unknown, max = 500) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()).slice(0, max) : []);
const obj = (raw: unknown): Record<string, unknown> => {
  if (typeof raw === "string") { try { raw = JSON.parse(raw); } catch { return {}; } }
  return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
};
const zone = (v: unknown) => { try { new Intl.DateTimeFormat("en", { timeZone: String(v) }); return String(v); } catch { return "UTC"; } };

export function normalizeChannelOptions(raw: unknown): ChannelOptions {
  const o = obj(raw);
  const time = (v: unknown) => (HHMM.test(String(v)) ? String(v) : "");
  return { monitorIds: strings(o.monitorIds), tags: strings(o.tags, 30), quietFrom: time(o.quietFrom), quietTo: time(o.quietTo), timeZone: o.timeZone ? zone(o.timeZone) : "UTC", template: String(o.template ?? "").slice(0, 1000) };
}

/** No rule means every monitor; otherwise the monitor must be listed or carry one of the tags. */
export function covers(o: ChannelOptions, m: { id: string; tags: string } | undefined) {
  if (!o.monitorIds.length && !o.tags.length) return true;
  if (!m) return false;
  const tags = m.tags.split(",").map((t) => t.trim().toLowerCase());
  return o.monitorIds.includes(m.id) || o.tags.some((t) => tags.includes(t.toLowerCase()));
}

export function isQuiet(o: ChannelOptions, now = Date.now()) {
  if (!o.quietFrom || !o.quietTo || o.quietFrom === o.quietTo) return false;
  const t = new Intl.DateTimeFormat("en-GB", { timeZone: o.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  return o.quietFrom < o.quietTo ? t >= o.quietFrom && t < o.quietTo : t >= o.quietFrom || t < o.quietTo;
}

export const renderTemplate = (template: string, v: Record<string, string>) => template.replace(/\{(monitor|status|message|target|time)\}/g, (_, k: string) => v[k] ?? "");

export function normalizeOnCall(raw: unknown): OnCall {
  const o = obj(raw);
  return { channelIds: strings(o.channelIds, 20), days: Math.min(31, Math.max(1, Math.round(Number(o.days)) || 7)), start: /^\d{4}-\d{2}-\d{2}$/.test(String(o.start)) ? String(o.start) : "2026-01-05" };
}
/** The channel on duty, or null when there is no rotation. Shifts change at 00:00 UTC. */
export function onDuty(o: OnCall, now = Date.now()): string | null {
  const n = o.channelIds.length;
  if (!n) return null;
  const shift = Math.floor((now - Date.parse(o.start + "T00:00:00Z")) / (o.days * 86400000));
  return o.channelIds[((shift % n) + n) % n];
}
