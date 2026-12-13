import { normalizeStyle } from "./page-style";
import { normalizeOptions, safeImage } from "./page-options";
import { eq, ne } from "drizzle-orm";
import { db, transact, statusPages, statusGroups, statusGroupMonitors } from "@/db";
import bcrypt from "bcryptjs";
import { slugify } from "./utils";

type Input = { title?: string; slug?: string; description?: string; logoUrl?: string; domain?: string; accessPassword?: string; clearPassword?: boolean; footer?: string; customCss?: string; style?: unknown; options?: unknown; theme?: string; layout?: string; accent?: string; isHome?: boolean; groups?: { name: string; monitorIds: string[] }[] };

export async function savePage(id: string | null, b: Input) {
  const title = String(b.title ?? "").trim();
  if (!title) throw new Error("Title is required");
  const slug = slugify(b.slug || title);
  if (!slug) throw new Error("Invalid slug");
  const dup = await db.select().from(statusPages).where(eq(statusPages.slug, slug));
  if (dup.some((d) => d.id !== id)) throw new Error("Slug already in use");
  const values = { domain: String(b.domain ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/:].*$/, ""), footer: String(b.footer ?? "").slice(0, 300), customCss: String(b.customCss ?? "").slice(0, 8000).replace(/<\/style/gi, ""), title, slug, description: String(b.description ?? ""), logoUrl: safeImage(b.logoUrl),
    ...(b.options !== undefined ? { options: JSON.stringify(normalizeOptions(b.options)) } : {}),
    theme: ["dark", "light", "midnight"].includes(String(b.theme)) ? String(b.theme) : "dark",
    layout: ["classic", "compact", "cards"].includes(String(b.layout)) ? String(b.layout) : "classic",
    accent: /^#[0-9a-fA-F]{6}$/.test(String(b.accent)) ? String(b.accent) : "#7c83ff", isHome: Boolean(b.isHome),
    ...(b.style !== undefined ? { style: JSON.stringify(normalizeStyle(b.style)) } : {}) };
  const access = b.accessPassword ? { accessPassword: await bcrypt.hash(String(b.accessPassword), 10) } : b.clearPassword ? { accessPassword: "" } : {};
  return transact(async (db) => {
    let pageId = id;
    if (id) {
      const [r] = await db.update(statusPages).set({ ...values, ...access }).where(eq(statusPages.id, id)).returning();
      if (!r) throw new Error("Not found");
    } else pageId = (await db.insert(statusPages).values({ ...values, ...access }).returning())[0].id;
    if (values.isHome) await db.update(statusPages).set({ isHome: false }).where(ne(statusPages.id, pageId!));
    if (b.groups) {
      await db.delete(statusGroups).where(eq(statusGroups.pageId, pageId!));
      for (const [gi, g] of b.groups.entries()) {
        const [gr] = await db.insert(statusGroups).values({ pageId: pageId!, name: g.name || "Services", position: gi }).returning();
        for (const [mi, mid] of g.monitorIds.entries()) await db.insert(statusGroupMonitors).values({ groupId: gr.id, monitorId: mid, position: mi });
      }
    }
    const row = (await db.select().from(statusPages).where(eq(statusPages.id, pageId!)))[0];
    const { accessPassword, ...safe } = row;
    return { ...safe, hasPassword: !!accessPassword };
  });
}

/** Copy a page with its groups and password hash; the copy gets its own address and is never the home page. */
export async function duplicatePage(id: string) {
  return transact(async (db) => {
    const [src] = await db.select().from(statusPages).where(eq(statusPages.id, id));
    if (!src) return null;
    const taken = new Set((await db.select({ slug: statusPages.slug }).from(statusPages)).map((r) => r.slug));
    let slug = `${src.slug}-copy`;
    for (let i = 2; taken.has(slug); i++) slug = `${src.slug}-copy-${i}`;
    const { id: _id, createdAt: _at, ...rest } = src;
    const [copy] = await db.insert(statusPages).values({ ...rest, title: `${src.title} (copy)`, slug, domain: "", isHome: false }).returning();
    for (const g of await db.select().from(statusGroups).where(eq(statusGroups.pageId, id))) {
      const [ng] = await db.insert(statusGroups).values({ pageId: copy.id, name: g.name, position: g.position }).returning();
      for (const l of await db.select().from(statusGroupMonitors).where(eq(statusGroupMonitors.groupId, g.id))) await db.insert(statusGroupMonitors).values({ groupId: ng.id, monitorId: l.monitorId, position: l.position });
    }
    return { id: copy.id, slug: copy.slug };
  });
}
