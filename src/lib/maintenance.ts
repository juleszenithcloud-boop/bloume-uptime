import { eq } from "drizzle-orm";
import { db, maintenances, monitors } from "@/db";
import { occurrences } from "./recurrence";
import { notifyMaintenanceSubscribers } from "./subscribers";

type Monitor = typeof monitors.$inferSelect;
export type Window = typeof maintenances.$inferSelect;

export const allWindows = async () => await db.select().from(maintenances);
const ids = (w: Window): string[] => { try { return JSON.parse(w.monitorIds); } catch { return []; } };
/** A window with no monitor ids applies to every monitor. */
export const windowCovers = (w: Window, monitorId: string) => { const l = ids(w); return l.length === 0 || l.includes(monitorId); };
export const windowActive = (w: Window, now = Date.now()) => occurrences(w, now, now + 1, 1).length > 0;

export function inMaintenance(m: Pick<Monitor, "id" | "maintenanceUntil">, windows: Window[], now = Date.now()) {
  return (m.maintenanceUntil ?? 0) > now || windows.some((w) => windowActive(w, now) && windowCovers(w, m.id));
}

/** Email subscribers once per occurrence, "announceHours" before it starts. Returns how many were announced. */
export async function announceMaintenances(windows: Window[], now = Date.now()) {
  let n = 0;
  for (const w of windows) {
    if (!w.announceHours) continue;
    const next = occurrences(w, now, now + w.announceHours * 3600000 + 1).find((o) => o.startsAt > now);
    if (!next || w.announced === next.startsAt) continue;
    await db.update(maintenances).set({ announced: next.startsAt }).where(eq(maintenances.id, w.id));
    void notifyMaintenanceSubscribers(w.title, next.startsAt, next.endsAt, ids(w));
    n++;
  }
  return n;
}
