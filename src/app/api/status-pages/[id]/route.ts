import type { NextRequest } from "next/server";
import { eq, asc, inArray } from "drizzle-orm";
import { db, statusPages, statusGroups, statusGroupMonitors } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
import { savePage } from "@/lib/pages";
export const dynamic = "force-dynamic";
type P = { id: string };
export const GET = withAuth<P>(async (_r, { params }) => {
  const [p] = await db.select().from(statusPages).where(eq(statusPages.id, (await params).id));
  if (!p) return err("Not found", 404);
  const groups = await db.select().from(statusGroups).where(eq(statusGroups.pageId, p.id)).orderBy(asc(statusGroups.position));
  const links = groups.length ? await db.select().from(statusGroupMonitors).where(inArray(statusGroupMonitors.groupId, groups.map((g) => g.id))).orderBy(asc(statusGroupMonitors.position)) : [];
  const { accessPassword, ...safe } = p;
  return json({ ...safe, hasPassword: !!accessPassword, groups: groups.map((g) => ({ name: g.name, monitorIds: links.filter((l) => l.groupId === g.id).map((l) => l.monitorId) })) });
});
export const PUT = withAuth<P>(async (req: NextRequest, { params }) => {
  try { return json(await savePage((await params).id, await body(req))); } catch (e) { return err((e as Error).message); }
}, { editor: true });
export const DELETE = withAuth<P>(async (_r, { params }) => {
  await db.delete(statusPages).where(eq(statusPages.id, (await params).id));
  return json({ ok: true });
}, { editor: true });
