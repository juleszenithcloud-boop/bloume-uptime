import { db, maintenances, monitors } from "@/db";

type Monitor = typeof monitors.$inferSelect;
export type Window = typeof maintenances.$inferSelect;

export const allWindows = async () => await db.select().from(maintenances);
const ids = (w: Window): string[] => { try { return JSON.parse(w.monitorIds); } catch { return []; } };
/** A window with no monitor ids applies to every monitor. */
export const windowCovers = (w: Window, monitorId: string) => { const l = ids(w); return l.length === 0 || l.includes(monitorId); };
export const windowActive = (w: Window, now = Date.now()) => w.startsAt <= now && now < w.endsAt;

export function inMaintenance(m: Pick<Monitor, "id" | "maintenanceUntil">, windows: Window[], now = Date.now()) {
  return (m.maintenanceUntil ?? 0) > now || windows.some((w) => windowActive(w, now) && windowCovers(w, m.id));
}
