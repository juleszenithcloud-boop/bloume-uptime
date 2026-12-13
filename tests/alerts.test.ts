import { describe, it, expect, vi, afterEach } from "vitest";
import { eq } from "drizzle-orm";
import { db, channels, deliveries, monitors } from "@/db";
import { covers, isQuiet, normalizeChannelOptions, onDuty } from "@/lib/alert-rules";
import { notifyAll } from "@/lib/notify";
import { setSetting } from "@/lib/settings";

const mkChannel = async (v: Partial<typeof channels.$inferInsert> = {}) => (await db.insert(channels).values({ name: "c", type: "mattermost", config: JSON.stringify({ url: "http://hook.test" }), ...v }).returning())[0];
const ev = { kind: "down" as const, monitor: "api", message: "boom", at: Date.now() };
const log = async (id: string) => await db.select().from(deliveries).where(eq(deliveries.channelId, id));
afterEach(() => { vi.unstubAllGlobals(); delete process.env.NOTIFY_RETRY_MS; });

describe("alert rules", () => {
  it("routes by monitor or tag", () => {
    const o = normalizeChannelOptions({ monitorIds: ["a"], tags: ["Prod"] });
    expect([covers(o, { id: "a", tags: "" }), covers(o, { id: "b", tags: "x, prod" }), covers(o, { id: "b", tags: "" }), covers(normalizeChannelOptions("{}"), undefined)]).toEqual([true, true, false, true]);
  });
  it("handles quiet hours over midnight in the chosen time zone", () => {
    const o = normalizeChannelOptions({ quietFrom: "22:00", quietTo: "07:00", timeZone: "Europe/Paris" });
    expect([isQuiet(o, Date.parse("2026-01-10T22:30:00Z")), isQuiet(o, Date.parse("2026-01-10T06:30:00Z")), isQuiet(o, Date.parse("2026-01-10T12:00:00Z"))]).toEqual([true, false, false]);
  });
  it("rotates the on-call channel", () => {
    const o = { channelIds: ["a", "b"], days: 7, start: "2026-01-05" };
    expect(["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-04"].map((d) => onDuty(o, Date.parse(d + "T12:00:00Z")))).toEqual(["a", "b", "a", "b"]);
  });
});

describe("delivery", () => {
  it("retries a failed send and records it, with the template applied", async () => {
    process.env.NOTIFY_RETRY_MS = "1,1";
    const bodies: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: RequestInit) => { bodies.push(String(init.body)); return new Response("", { status: bodies.length < 2 ? 500 : 200 }); }));
    const c = await mkChannel({ options: JSON.stringify({ template: "{monitor}={status}" }) });
    await notifyAll(ev);
    expect((await log(c.id)).map((d) => [d.ok, d.attempts])).toEqual([[true, 2]]);
    expect(bodies[1]).toContain("api=down");
    await db.delete(channels);
  });
  it("sends simultaneous outages as one message, before the recovery", async () => {
    const bodies: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: RequestInit) => { bodies.push(String(init.body)); return new Response(""); }));
    setSetting("groupSeconds", "60");
    await mkChannel();
    await notifyAll(ev);
    await notifyAll({ ...ev, monitor: "web" });
    expect(bodies).toHaveLength(0);
    await notifyAll({ ...ev, kind: "up" });
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toContain("2 monitors");
    setSetting("groupSeconds", "0");
    await db.delete(channels);
  });
  it("skips a channel that does not cover the monitor", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("")));
    const [m] = await db.insert(monitors).values({ name: "x", type: "http", target: "http://x" }).returning();
    const c = await mkChannel({ options: JSON.stringify({ tags: ["prod"] }) });
    await notifyAll({ ...ev, monitorId: m.id });
    expect(await log(c.id)).toHaveLength(0);
  });
});
