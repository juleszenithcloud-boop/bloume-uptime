// Pure incident helpers (safe to import on the client). Template texts are translation keys.
export const TEMPLATES = [
  { id: "outage", name: "Service outage", title: "Service unavailable", impact: "critical", message: "The service is currently unavailable. We are working to restore it." },
  { id: "slow", name: "Slow performance", title: "Degraded performance", impact: "minor", message: "Response times are higher than usual. We are investigating." },
  { id: "partial", name: "Partial outage", title: "Partial disruption", impact: "major", message: "Some users may experience errors. We are investigating." },
  { id: "vendor", name: "Third-party provider", title: "Issue with a third-party provider", impact: "major", message: "A provider we rely on is having problems. We are following the situation." },
  { id: "security", name: "Security", title: "Security investigation", impact: "major", message: "We are investigating a security report. We will share more as soon as we can." },
];

export const durationMs = (i: { createdAt: number; resolvedAt: number | null }, now = Date.now()) => (i.resolvedAt ?? now) - i.createdAt;

export function parseIds(v: string | null | undefined): string[] {
  try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
}

type Inc = { title: string; impact: string; status: string; createdAt: number; resolvedAt: number | null; postmortem: string; updates: { status: string; message: string; createdAt: number }[] };
/** One incident as a Markdown report, oldest update first. */
export function toMarkdown(i: Inc, affected: string[] = []): string {
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  return [`# ${i.title}`, "", `- Impact: ${i.impact}`, `- Status: ${i.status}`, `- Started: ${iso(i.createdAt)}`, ...(i.resolvedAt ? [`- Resolved: ${iso(i.resolvedAt)}`] : []),
    ...(affected.length ? [`- Affected: ${affected.join(", ")}`] : []), "", "## Updates", "",
    ...[...i.updates].sort((a, b) => a.createdAt - b.createdAt).map((u) => `- **${iso(u.createdAt)}** (${u.status}): ${u.message}`),
    ...(i.postmortem ? ["", "## Post-mortem", "", i.postmortem] : []), ""].join("\n");
}
