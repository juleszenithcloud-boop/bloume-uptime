import { db, getSqlite, monitors, statusPages, statusGroups, statusGroupMonitors } from "@/db";
import { asc, eq } from "drizzle-orm";
import { parseMonitorInput } from "./monitor-input";
import { savePage } from "./pages";

export const VERSION = "1.2.0";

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
    out.push({ title: p.title, slug: p.slug, description: p.description, logoUrl: p.logoUrl, theme: p.theme, layout: p.layout, accent: p.accent, footer: p.footer, customCss: p.customCss, isHome: p.isHome, groups: gs });
  }
  return {
    version: VERSION, exportedAt: new Date().toISOString(),
    monitors: ms.map((m) => ({ ref: m.id, name: m.name, type: m.type, target: m.target, port: m.port, method: m.method, headers: m.headers, body: m.body,
      expectedStatus: m.expectedStatus, keyword: m.keyword, intervalSec: m.intervalSec, timeoutMs: m.timeoutMs, retries: m.retries, paused: m.paused })),
    statusPages: out,
  };
}

type Dump = { monitors?: Record<string, unknown>[]; statusPages?: (Record<string, unknown> & { groups?: { name: string; monitors: string[] }[]; slug?: string })[] };

export async function importAll(d: Dump) {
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

export const backupBuffer = () => getSqlite().serialize();
