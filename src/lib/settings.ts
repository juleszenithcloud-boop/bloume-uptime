import { eq } from "drizzle-orm";
import { db, settings } from "@/db";
export const DEFAULTS = { autoIncidents: "false", autoIncidentImpact: "major", repeatMinutes: "0", weeklyDigest: "false", lastDigest: "" } as const;
export type SettingKey = keyof typeof DEFAULTS;
export function getSetting(key: SettingKey): string {
  return db.select().from(settings).where(eq(settings.key, key)).get()?.value ?? DEFAULTS[key];
}
export function setSetting(key: SettingKey, value: string) {
  db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).run();
}
export const allSettings = () => Object.fromEntries((Object.keys(DEFAULTS) as SettingKey[]).map((k) => [k, getSetting(k)]));
