// Pure helpers for the monitor list and detail screens (safe to import on the client).
export type SortKey = "recent" | "name" | "status" | "latency" | "uptime";
type Row = { name: string; status: string; paused: boolean; lastLatency: number | null; uptime24: number | null };
const RANK: Record<string, number> = { down: 0, degraded: 1, pending: 2, up: 3 };
export const stateOf = (m: { status: string; paused: boolean }) => (m.paused ? "paused" : m.status);

export function sortMonitors<T extends Row>(list: T[], key: SortKey): T[] {
  if (key === "recent") return list;
  const rank = (m: Row) => (m.paused ? 9 : RANK[m.status] ?? 5);
  return [...list].sort((a, b) =>
    (key === "status" ? rank(a) - rank(b) : key === "latency" ? (b.lastLatency ?? -1) - (a.lastLatency ?? -1) : key === "uptime" ? (a.uptime24 ?? 101) - (b.uptime24 ?? 101) : 0) || a.name.localeCompare(b.name));
}

export const splitTags = (tags: string) => tags.split(",").map((t) => t.trim()).filter(Boolean);

/** CSV with quoting, and a leading apostrophe on values a spreadsheet would run as a formula. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map((v) => {
    let s = v == null ? "" : String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n");
}

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Compact duration such as "3d 4h", "2h 5m" or "45s". */
export function since(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m` : `${s}s`;
}

/** Minutes of downtime implied by an uptime percentage over a window. */
export const downtimeMin = (uptime: number, days: number) => Math.round(((100 - uptime) / 100) * days * 1440);
