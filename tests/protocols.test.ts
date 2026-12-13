import { describe, it, expect, afterAll } from "vitest";
import net from "node:net";
import dgram from "node:dgram";
import http2 from "node:http2";
import { eq } from "drizzle-orm";
import { db, alerts, events, monitors } from "@/db";
import { runCheck, type CheckInput } from "@/lib/checks";
import { recordResult } from "@/lib/monitor-engine";

const closers: (() => void)[] = [];
afterAll(() => closers.forEach((c) => c()));
const tcp = (onConnect: (s: net.Socket) => void) => new Promise<number>((done) => {
  const srv = net.createServer((s) => { s.on("error", () => {}); onConnect(s); });
  closers.push(() => srv.close());
  srv.listen(0, "127.0.0.1", () => done((srv.address() as net.AddressInfo).port));
});
const udp = (reply: (d: Buffer) => Buffer) => new Promise<number>((done) => {
  const s = dgram.createSocket("udp4");
  s.on("message", (d, from) => s.send(reply(d), from.port, from.address));
  closers.push(() => s.close());
  s.bind(0, "127.0.0.1", () => done(s.address().port));
});
const check = (type: string, port: number, v: Partial<CheckInput> = {}) =>
  runCheck({ type, target: "127.0.0.1", port, method: "GET", headers: "{}", body: "", expectedStatus: "200", keyword: "", timeoutMs: 2000, ...v });

describe("protocol checks", () => {
  it("smtp and imap read the greeting", async () => {
    const smtp = await tcp((s) => { s.write("220 mail ready\r\n"); s.on("data", (d) => { if (String(d).startsWith("EHLO")) s.write("250-mail\r\n250 OK\r\n"); }); });
    const imap = await tcp((s) => s.write("* OK IMAP ready\r\n"));
    expect((await check("smtp", smtp)).up).toBe(true);
    expect((await check("imap", imap)).up).toBe(true);
    expect((await check("imap", smtp)).up).toBe(false);
  });
  it("redis authenticates, matches the reply and refuses writes", async () => {
    const port = await tcp((s) => s.on("data", (d) => s.write(String(d).includes("AUTH") ? "+OK\r\n" : "$5\r\nhello\r\n")));
    expect((await check("redis", port, { body: "GET k", keyword: "hello", basicAuth: "u:test" })).up).toBe(true);
    expect((await check("redis", port, { body: "FLUSHALL" })).error).toMatch(/read-only/);
  });
  it("source answers the challenge and reports players", async () => {
    const port = await udp((d) => d.length < 29 ? Buffer.from([255, 255, 255, 255, 0x41, 1, 2, 3, 4])
      : Buffer.concat([Buffer.from([255, 255, 255, 255, 0x49, 17]), Buffer.from("srv\0gm_flatgrass\0garrysmod\0Sandbox\0"), Buffer.from([0, 0, 3, 16, 0])]));
    expect((await check("source", port)).info).toBe("3/16 players · gm_flatgrass");
  });
  it("minecraft reports players", async () => {
    const json = Buffer.from(JSON.stringify({ players: { online: 2, max: 20 }, version: { name: "1.21" } }));
    const body = Buffer.concat([Buffer.from([0, json.length]), json]);
    const port = await tcp((s) => s.once("data", () => s.write(Buffer.concat([Buffer.from([body.length]), body]))));
    expect((await check("minecraft", port)).info).toBe("2/20 players · 1.21");
  });
  it("udp expects the keyword", async () => {
    const port = await udp(() => Buffer.from("pong"));
    expect((await check("udp", port, { keyword: "pong" })).up).toBe(true);
    expect((await check("udp", port, { keyword: "nope" })).up).toBe(false);
  });
  it("grpc reads the health status", async () => {
    let status = 1;
    const srv = http2.createServer();
    srv.on("stream", (stream) => { const s = stream as http2.ServerHttp2Stream;
      s.on("error", () => {});
      s.respond({ ":status": 200, "content-type": "application/grpc" }, { waitForTrailers: true });
      s.on("wantTrailers", () => s.sendTrailers({ "grpc-status": "0" }));
      s.end(Buffer.from([0, 0, 0, 0, 2, 8, status]));
    });
    closers.push(() => srv.close());
    const port = await new Promise<number>((done) => srv.listen(0, "127.0.0.1", () => done((srv.address() as net.AddressInfo).port)));
    expect((await check("grpc", port)).up).toBe(true);
    status = 2;
    expect((await check("grpc", port)).error).toMatch(/not serving/);
  });
});

describe("dependencies and changes", () => {
  const mk = async (v: Partial<typeof monitors.$inferInsert>) => (await db.insert(monitors).values({ name: "m", type: "http", target: "http://x", status: "up", ...v }).returning())[0];
  it("opens no alert while the parent is down", async () => {
    const parent = await mk({ status: "down" });
    const child = await mk({ parentId: parent.id });
    await recordResult(child, { up: false, latency: null, error: "x" });
    expect(await db.select().from(alerts).where(eq(alerts.monitorId, child.id))).toHaveLength(0);
  });
  it("records a certificate change once", async () => {
    let m = await mk({ watchCert: true });
    for (const certPrint of ["AA", "BB", "BB"]) {
      await recordResult(m, { up: true, latency: 1, certPrint });
      m = (await db.select().from(monitors).where(eq(monitors.id, m.id)))[0];
    }
    expect((await db.select().from(events).where(eq(events.monitorId, m.id))).map((e) => e.message)).toEqual(["The TLS certificate changed."]);
  });
});
