import { eq } from "drizzle-orm";
import { db, settings } from "@/db";
export const DEFAULTS = { autoIncidents: "false", autoIncidentImpact: "major", repeatMinutes: "0", weeklyDigest: "false", lastDigest: "", geminiKey: "", geminiModel: "gemini-2.5-flash", aiEmails: "false", aiLanguage: "en", aiRootCause: "false", vapidPublic: "", vapidPrivate: "", escalation: "[]", brandName: "", brandLogoUrl: "", monthlyReport: "false", lastMonthly: "", tvToken: "", lastBackup: "", hubRegion: "Primary", hubLat: "", hubLon: "" } as const;
export type SettingKey = keyof typeof DEFAULTS;
export function getSetting(key: SettingKey): string {
  return db.select().from(settings).where(eq(settings.key, key)).get()?.value ?? DEFAULTS[key];
}
export function setSetting(key: SettingKey, value: string) {
  db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).run();
}
/** Settings safe to send to the browser: the Gemini key itself is never returned. */
export function allSettings() {
  const out: Record<string, string | boolean> = Object.fromEntries((Object.keys(DEFAULTS) as SettingKey[]).filter((k) => !["geminiKey", "lastDigest", "vapidPrivate", "vapidPublic", "tvToken", "lastMonthly", "lastBackup", "escalation"].includes(k)).map((k) => [k, getSetting(k)]));
  out.geminiConfigured = getSetting("geminiKey") !== "";
  return out;
}
