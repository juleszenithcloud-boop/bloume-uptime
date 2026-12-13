import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { db, monitors, statusPages } from "@/db";
import { normalizeOptions, parseLinks, safeImage } from "@/lib/page-options";
import { duplicatePage, savePage } from "@/lib/pages";
import { getStatusPageData, pageWithMonitors } from "@/lib/stats";
import { wants } from "@/lib/subscribers";

const mk = async () => (await db.insert(monitors).values({ name: "svc", type: "http", target: "http://x", status: "up" }).returning())[0];

describe("page options", () => {
  it("rejects script addresses in images and links", () => {
    expect(safeImage("javascript:alert(1)")).toBe("");
    expect(safeImage("//evil.example/x.png")).toBe("");
    expect(safeImage("data:text/html;base64,AAAA")).toBe("");
    expect(safeImage("data:image/png;base64,iVBO=")).toContain("data:image/png");
    expect(parseLinks("a | javascript:alert(1)\nb | https://ok.example")).toEqual([{ label: "b", url: "https://ok.example" }]);
    expect(normalizeOptions("not json").showUptime).toBe(true);
  });
  it("leaves hidden metrics out of the public data", async () => {
    const m = await mk();
    await savePage(null, { title: "Hidden", slug: "hidden", options: { showUptime: false, showBars: false, showLatency: false }, groups: [{ name: "g", monitorIds: [m.id] }] });
    const d = (await getStatusPageData("hidden"))!;
    const shown = d.groups[0].monitors[0] as { uptime90: unknown; bars: unknown[]; spark: unknown[] };
    expect([shown.uptime90, shown.bars, shown.spark]).toEqual([null, [], []]);
  });
  it("duplicates a page with its groups and keeps it private", async () => {
    const m = await mk();
    const p = await savePage(null, { title: "Private", slug: "private", accessPassword: "test-password", isHome: true, groups: [{ name: "g", monitorIds: [m.id] }] });
    const copy = (await duplicatePage(p.id))!;
    const [row] = await db.select().from(statusPages).where(eq(statusPages.id, copy.id));
    expect([copy.slug, row.isHome, !!row.accessPassword]).toEqual(["private-copy", false, true]);
    expect((await pageWithMonitors(copy.slug))!.monitors.map((x) => x.id)).toEqual([m.id]);
  });
  it("sends a picked-services subscriber only what concerns them", () => {
    const s = { monitorIds: '["a"]' };
    expect([wants(s, ["a"]), wants(s, ["b"]), wants(s, []), wants({ monitorIds: "[]" }, ["b"])]).toEqual([true, false, true, true]);
  });
});
