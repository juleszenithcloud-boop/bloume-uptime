// Client-safe presets (no Node imports).
export type MonitorPreset = { id: string; name: string; emoji: string; desc: string; values: Record<string, unknown> };
export const MONITOR_PRESETS: MonitorPreset[] = [
  { id: "website", name: "Website", emoji: "🌐", desc: "HTTPS page + SSL expiry", values: { type: "http", target: "https://", name: "Website", expectedStatus: "200-299" } },
  { id: "api", name: "API health", emoji: "⚡", desc: "JSON endpoint with keyword", values: { type: "http", target: "https://", name: "API", keyword: "ok", expectedStatus: "200" } },
  { id: "minecraft", name: "Minecraft", emoji: "⛏️", desc: "TCP 25565", values: { type: "tcp", target: "", port: 25565, name: "Minecraft server" } },
  { id: "game", name: "Game server", emoji: "🎮", desc: "TCP 27015 (Source / GMod)", values: { type: "tcp", target: "", port: 27015, name: "Game server" } },
  { id: "ssh", name: "SSH", emoji: "🔐", desc: "TCP 22", values: { type: "tcp", target: "", port: 22, name: "SSH" } },
  { id: "postgres", name: "PostgreSQL", emoji: "🐘", desc: "TCP 5432", values: { type: "tcp", target: "", port: 5432, name: "PostgreSQL" } },
  { id: "mysql", name: "MySQL", emoji: "🐬", desc: "TCP 3306", values: { type: "tcp", target: "", port: 3306, name: "MySQL" } },
  { id: "ping", name: "Ping", emoji: "📡", desc: "ICMP (TCP fallback)", values: { type: "ping", target: "", name: "Server ping" } },
  { id: "dns", name: "DNS record", emoji: "🧭", desc: "A / MX / TXT / NS resolution", values: { type: "dns", target: "", method: "A", name: "DNS" } },
  { id: "domain", name: "Domain expiry", emoji: "📅", desc: "Warns before your domain expires", values: { type: "domain", target: "", keyword: "30", intervalSec: 86400, name: "Domain" } },
  { id: "flow", name: "API flow", emoji: "🔀", desc: "Login → call → assert (multi-step)", values: { type: "flow", name: "User journey", body: "" } },
  { id: "mc-players", name: "Minecraft players", emoji: "🧱", desc: "Player count and version", values: { type: "minecraft", target: "", port: 25565, name: "Minecraft server" } },
  { id: "source", name: "Source players", emoji: "🕹️", desc: "Player count and map (GMod, CS)", values: { type: "source", target: "", port: 27015, name: "Game server" } },
  { id: "smtp", name: "SMTP", emoji: "✉️", desc: "Mail server greeting", values: { type: "smtp", target: "", port: 25, name: "SMTP" } },
  { id: "cron", name: "Cron / Heartbeat", emoji: "💓", desc: "Your script pings us", values: { type: "push", name: "Nightly job", intervalSec: 3600 } },
];

export type StatusTemplate = {
  id: string; name: string; desc: string; theme: "dark" | "light" | "midnight"; layout: "classic" | "compact" | "cards"; accent: string;
  groups: Record<string, string>; // monitor type -> group name (used to auto-fill from existing monitors)
};
export const STATUS_TEMPLATES: StatusTemplate[] = [
  { id: "classic", name: "Classic", desc: "Dark, full 90-day bars", theme: "dark", layout: "classic", accent: "#7c83ff", groups: { http: "Services", tcp: "Services", ping: "Services", push: "Services" } },
  { id: "saas", name: "SaaS", desc: "Cards, light & clean", theme: "light", layout: "cards", accent: "#4f46e5", groups: { http: "Website & API", tcp: "Infrastructure", ping: "Network", push: "Background jobs" } },
  { id: "gaming", name: "Game servers", desc: "Midnight, compact list", theme: "midnight", layout: "compact", accent: "#22d3ee", groups: { tcp: "Game servers", http: "Web & Store", ping: "Network", push: "Tasks" } },
  { id: "minimal", name: "Minimal", desc: "Light, compact rows", theme: "light", layout: "compact", accent: "#18181b", groups: { http: "Services", tcp: "Services", ping: "Services", push: "Services" } },
  { id: "infra", name: "Infrastructure", desc: "Dark cards by layer", theme: "dark", layout: "cards", accent: "#3ecf8e", groups: { http: "Applications", tcp: "Services", ping: "Servers", push: "Jobs" } },
];

/** Build groups from a template + list of monitors. */
export function autoGroups(t: StatusTemplate, mons: { id: string; type: string }[]) {
  const out = new Map<string, string[]>();
  for (const m of mons) {
    const g = t.groups[m.type] ?? "Services";
    out.set(g, [...(out.get(g) ?? []), m.id]);
  }
  return [...out].map(([name, monitorIds]) => ({ name, monitorIds }));
}
