// Pure maintenance-window maths (safe to import on the client). Recurring windows repeat at the same UTC time.
export const RECURRENCES = ["", "daily", "weekly", "monthly"] as const;
type W = { startsAt: number; endsAt: number; recurrence?: string };
const DAY = 86400000;

/** Start of the n-th repetition, or null when that month has no such day (same rule as iCalendar). */
function nth(start: number, recurrence: string, n: number): number | null {
  if (recurrence === "daily") return start + n * DAY;
  if (recurrence === "weekly") return start + n * 7 * DAY;
  const s = new Date(start), d = new Date(start);
  d.setUTCDate(1);
  d.setUTCMonth(s.getUTCMonth() + n);
  d.setUTCDate(s.getUTCDate());
  return d.getUTCDate() === s.getUTCDate() ? d.getTime() : null;
}

/** Occurrences overlapping [from, to), oldest first. */
export function occurrences(w: W, from: number, to: number, max = 400): { startsAt: number; endsAt: number }[] {
  const len = w.endsAt - w.startsAt;
  const out: { startsAt: number; endsAt: number }[] = [];
  if (!w.recurrence) return w.endsAt > from && w.startsAt < to ? [{ startsAt: w.startsAt, endsAt: w.endsAt }] : out;
  const period = w.recurrence === "daily" ? DAY : w.recurrence === "weekly" ? 7 * DAY : 31 * DAY;
  for (let n = Math.max(0, Math.floor((from - w.endsAt) / period)); out.length < max; n++) {
    const s = nth(w.startsAt, w.recurrence, n);
    if (s === null) continue;
    if (s >= to) break;
    if (s + len > from) out.push({ startsAt: s, endsAt: s + len });
  }
  return out;
}

/** The running or next occurrence, or null once a one-off window is over. */
export const nextOccurrence = (w: W, now = Date.now()) => occurrences(w, now, now + 400 * DAY, 1)[0] ?? (w.startsAt > now ? { startsAt: w.startsAt, endsAt: w.endsAt } : null);

/** A recurring window must end before it starts again. */
export const tooLong = (recurrence: string, len: number) => !!recurrence && len >= (recurrence === "daily" ? DAY : recurrence === "weekly" ? 7 * DAY : 28 * DAY);
