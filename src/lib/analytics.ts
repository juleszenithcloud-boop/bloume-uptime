// Pure analytics maths (safe to import on the client).
export type Outage = { start: number; end: number; open: boolean };

/** Down periods from status changes (oldest first), clipped to [from, to]. */
export function outages(events: { ts: number; status: string }[], from: number, to: number): Outage[] {
  const out: Outage[] = [];
  let since: number | null = null;
  const add = (start: number, end: number, open: boolean) => { if (end > from && start < to) out.push({ start: Math.max(start, from), end: Math.min(end, to), open }); };
  for (const e of events) {
    if (e.status === "down") since ??= e.ts;
    else if (since !== null) { add(since, e.ts, false); since = null; }
  }
  if (since !== null) add(since, to, true);
  return out;
}

/** Mean time to recovery (finished outages only) and mean time between failures, in milliseconds. */
export function reliability(list: Outage[], from: number, to: number) {
  const closed = list.filter((o) => !o.open);
  const down = list.reduce((a, o) => a + o.end - o.start, 0);
  return { count: list.length, mttr: closed.length ? Math.round(closed.reduce((a, o) => a + o.end - o.start, 0) / closed.length) : null, mtbf: list.length ? Math.round((to - from - down) / list.length) : null };
}

/** Share of the allowed failures still unspent, in percent; negative once the objective is missed. */
export function errorBudget(total: number, failed: number, slo: number): number | null {
  if (!total) return null;
  const allowed = (total * (100 - slo)) / 100;
  if (!allowed) return failed ? -100 : 100;
  return Math.max(-999, Math.round((1 - failed / allowed) * 1000) / 10);
}

/** Change of the average latency between the first and second half of the period, in percent. */
export function trend(values: (number | null)[]): number | null {
  const v = values.filter((x): x is number => x != null);
  if (v.length < 4) return null;
  const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  const half = Math.floor(v.length / 2), before = mean(v.slice(0, half));
  return before ? Math.round(((mean(v.slice(-half)) - before) / before) * 100) : null;
}

/** 7 weekdays (Monday first) × 24 hours, from hourly counts, in the viewer's time zone (offset as Date#getTimezoneOffset). */
export function heatmap(hours: { hour: number; total: number; failed: number }[], offsetMin = 0) {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ total: 0, failed: 0 })));
  for (const h of hours) {
    const d = new Date(h.hour * 3600000 - offsetMin * 60000);
    const cell = grid[(d.getUTCDay() + 6) % 7][d.getUTCHours()];
    cell.total += h.total; cell.failed += h.failed;
  }
  return grid;
}
