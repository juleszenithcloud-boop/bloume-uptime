import { eq } from "drizzle-orm";
import { db, settings } from "@/db";
export const DEFAULTS = { autoIncidents: "false", autoIncidentImpact: "major", repeatMinutes: "0", weeklyDigest: "false", lastDigest: "", geminiKey: "", geminiModel: "gemini-2.5-flash", aiEmails: "false", aiLanguage: "en", aiRootCause: "false", vapidPublic: "", vapidPrivate: "", escalation: "[]", oncall: "{}", groupSeconds: "0", slo: "{}", brandName: "", brandLogoUrl: "", monthlyReport: "false", lastMonthly: "", tvToken: "", lastBackup: "", hubRegion: "Primary", hubLat: "", hubLon: "" } as const;
export type SettingKey = keyof typeof DEFAULTS;
// Settings are read synchronously all over the app, so they live in an in-memory cache that is loaded at boot,
// written through on change and (PostgreSQL / multi-instance) re-read periodically.
// On globalThis: Next bundles instrumentation (the engine) and route handlers separately, so module state is not shared.
const gs = globalThis as unknown as { __buSettings?: Map<string, string> };
const cache = (gs.__buSettings ??= new Map<string, string>());
export async function loadSettings() {
  const rows = await db.select().from(settings);
  cache.clear();
  for (const r of rows) cache.set(r.key, r.value);
}
export function getSetting(key: SettingKey): string {
  return cache.get(key) ?? DEFAULTS[key];
}
const writes = new Set<Promise<unknown>>();
export function setSetting(key: SettingKey, value: string) {
  cache.set(key, value);
  const p = db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).then(() => undefined, (e) => console.error("[settings] write failed:", (e as Error).message));
  writes.add(p); void p.finally(() => writes.delete(p));
}
/** Wait for pending setting writes (tests, shutdown). */
export const flushSettings = () => Promise.all([...writes]).then(() => undefined);
/** Settings safe to send to the browser: the Gemini key itself is never returned. */
export function allSettings() {
  const out: Record<string, string | boolean> = Object.fromEntries((Object.keys(DEFAULTS) as SettingKey[]).filter((k) => !["geminiKey", "lastDigest", "vapidPrivate", "vapidPublic", "tvToken", "lastMonthly", "lastBackup", "escalation", "oncall", "groupSeconds", "slo"].includes(k)).map((k) => [k, getSetting(k)]));
  out.geminiConfigured = getSetting("geminiKey") !== "";
  return out;
}
