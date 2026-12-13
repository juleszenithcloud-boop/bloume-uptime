import { db, isPg, getSqlite, monitors, statusPages, statusGroups, statusGroupMonitors } from "@/db";
import { asc, eq } from "drizzle-orm";
import { parseMonitorInput } from "./monitor-input";
import { savePage } from "./pages";

export const VERSION = "1.12.0";

export async function exportAll() {
  const ms = await db.select().from(monitors);
  const pages = await db.select().from(statusPages);
  const out = [];
  for (const p of pages) {
    const groups = await db.select().from(statusGroups).where(eq(statusGroups.pageId, p.id)).orderBy(asc(statusGroups.position));
    const gs = [];
    for (const g of groups) {
      const links = await db.select().from(statusGroupMonitors).where(eq(statusGroupMonitors.groupId, g.id)).orderBy(asc(statusGroupMonitors.position));
      gs.push({ name: g.name, monitors: links.map((l) => l.monitorId) });
    }
    out.push({ title: p.title, slug: p.slug, description: p.description, logoUrl: p.logoUrl, theme: p.theme, style: p.style, options: p.options, layout: p.layout, accent: p.accent, footer: p.footer, customCss: p.customCss, isHome: p.isHome, groups: gs });
  }
  return {
    version: VERSION, exportedAt: new Date().toISOString(),
    monitors: ms.map((m) => ({ ref: m.id, name: m.name, type: m.type, target: m.target, port: m.port, method: m.method, headers: m.headers, body: m.body,
      expectedStatus: m.expectedStatus, keyword: m.keyword, intervalSec: m.intervalSec, timeoutMs: m.timeoutMs, retries: m.retries, paused: m.paused, watchCert: m.watchCert, watchContent: m.watchContent, secHeaders: m.secHeaders })),
    statusPages: out,
  };
}

type Dump = { monitors?: Record<string, unknown>[]; statusPages?: (Record<string, unknown> & { groups?: { name: string; monitors: string[] }[]; slug?: string })[] };

type Kuma = Record<string, unknown>;
/** Best-effort conversion of an Uptime Kuma (v1) backup `monitorList` into our monitor format. */
export function kumaToMonitors(list: Kuma[]) {
  const out: Record<string, unknown>[] = [];
  for (const k of list) {
    const kind = String(k.type ?? "");
    const base: Record<string, unknown> = { ref: String(k.id ?? ""), name: String(k.name ?? "Imported"), intervalSec: Math.max(20, Number(k.interval) || 60), retries: Math.min(5, Number(k.maxretries) || 0),
      timeoutMs: Math.max(1000, Math.round((Number(k.timeout) || 10) * 1000)), paused: k.active === false || k.active === 0 };
    if (kind === "http" || kind === "keyword" || kind === "json-query") {
      Object.assign(base, { type: "http", target: String(k.url ?? ""), method: ["GET", "HEAD", "POST"].includes(String(k.method)) ? String(k.method) : "GET", keyword: kind === "keyword" ? String(k.keyword ?? "") : "",
        expectedStatus: Array.isArray(k.accepted_statuscodes) ? (k.accepted_statuscodes as string[]).join(",") : "200-299", insecure: !!k.ignoreTls, followRedirects: Number(k.maxredirects ?? 10) > 0 });
    } else if (kind === "smtp" && k.hostname) Object.assign(base, { type: "smtp", target: String(k.hostname ?? ""), port: Number(k.port) || 25 });
    else if (kind === "docker" && k.docker_container) Object.assign(base, { type: "docker", target: String(k.docker_container ?? "") });
    else if (kind === "port") Object.assign(base, { type: "tcp", target: String(k.hostname ?? ""), port: Number(k.port) || 80 });
    else if (kind === "ping") Object.assign(base, { type: "ping", target: String(k.hostname ?? "") });
    else if (kind === "push") Object.assign(base, { type: "push" });
    else if (kind === "dns") Object.assign(base, { type: "dns", target: String(k.hostname ?? ""), method: String(k.dns_resolve_type ?? "A"), keyword: "" });
    else continue;
    out.push(base);
  }
  return out;
}

export async function importAll(d: Dump & { monitorList?: Kuma[] }) {
  if (Array.isArray(d.monitorList)) d = { monitors: kumaToMonitors(d.monitorList) };
  const map = new Map<string, string>();
  let nm = 0, np = 0;
  for (const m of d.monitors ?? []) {
    const v = parseMonitorInput(m);
    const [row] = await db.insert(monitors).values(v as typeof monitors.$inferInsert).returning();
    map.set(String(m.ref ?? ""), row.id); nm++;
  }
  for (const p of d.statusPages ?? []) {
    let slug = String(p.slug ?? "page");
    for (let i = 2; ; i++) {
      try {
        await savePage(null, { ...(p as object), slug, groups: (p.groups ?? []).map((g) => ({ name: g.name, monitorIds: g.monitors.map((r) => map.get(r)).filter((x): x is string => !!x) })) });
        np++; break;
      } catch (e) { if (!/Slug/.test((e as Error).message) || i > 20) throw e; slug = `${p.slug}-${i}`; }
    }
  }
  return { monitors: nm, statusPages: np };
}

export const backupBuffer = () => {
  if (isPg) throw new Error("Database download is only available with SQLite; use pg_dump with PostgreSQL");
  return getSqlite().serialize();
};
