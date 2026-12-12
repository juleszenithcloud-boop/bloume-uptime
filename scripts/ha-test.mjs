// High-availability test: two instances of the built app sharing one PostgreSQL.
//   npm run build && npm run test:ha
// Uses HA_DATABASE_URL (a real, empty PostgreSQL database — CI does this); otherwise an in-process PGlite server.
import { spawn } from "node:child_process";
const embedded = !process.env.HA_DATABASE_URL;
const env = { ...process.env, DATABASE_URL: process.env.HA_DATABASE_URL || "postgres://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable", PG_POOL_MAX: "4", DATA_RETENTION_DAYS: "90" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [];
const start = (name, port) => { const p = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], { env: { ...env, PORT: String(port) } }) /* no wrapper: SIGKILL must hit the server itself */; p.log = ""; p.stdout.on("data", (d) => (p.log += d)); p.stderr.on("data", (d) => (p.log += d)); procs.push(p); return p; };
let failed = 0; const check = (n, ok, x = "") => { console.log(`${ok ? "✓" : "✗"} ${n} ${x}`); if (!ok) failed++; };
const A = "http://localhost:3301", B = "http://localhost:3302";
let cookie = "";
const call = async (base, m, u, body) => { const r = await fetch(base + u, { method: m, headers: { "content-type": "application/json", origin: base, cookie }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) }); const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch {} return { status: r.status, json: j, text: t }; };
const up = async (base) => { for (let i = 0; i < 60; i++) { try { if ((await fetch(base + "/api/health")).ok) return true; } catch {} await sleep(500); } return false; };
const health = async (base) => (await (await fetch(base + "/api/health")).json());
try {
  const a = start("a", 3301);
  if (embedded) { // the application is started first on purpose: it must wait for its database
    await sleep(3000);
    const { PGlite } = await import("@electric-sql/pglite");
    const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
    await new PGLiteSocketServer({ db: await PGlite.create(), port: 5433, host: "127.0.0.1", maxConnections: 60 }).start();
  }
  check("instance A up on PostgreSQL (even when started before it)", await up(A));
  const b = start("b", 3302); check("instance B up on the same database", await up(B));
  await sleep(8000);
  const [ha, hb] = [await health(A), await health(B)];
  check("both use pg", ha.database === "pg" && hb.database === "pg");
  check("exactly one leader", ha.leader !== hb.leader, `A=${ha.leader} B=${hb.leader}`);
  const s = await call(A, "POST", "/api/setup", { email: "ha@example.test", password: "ha-test-password-123" });
  check("setup on A", s.status < 300, String(s.status) + " " + s.text.slice(0, 100));
  if (!cookie) await call(A, "POST", "/api/auth/login", { email: "ha@example.test", password: "ha-test-password-123" });
  check("session created on A is valid on B", (await call(B, "GET", "/api/me")).status === 200);
  const mon = await call(B, "POST", "/api/monitors", { name: "HA", type: "http", target: `${B}/api/health`, intervalSec: 20 });
  check("monitor created on B", mon.status === 201, mon.text.slice(0, 120));
  const page = await call(A, "POST", "/api/status-pages", { title: "HA", slug: "ha", groups: [{ name: "g", monitorIds: [mon.json.id] }] });
  check("status page created (transaction)", page.status === 201, page.text.slice(0, 120));
  // live events reach the follower
  const follower = ha.leader ? B : A, leader = ha.leader ? A : B, leaderProc = ha.leader ? a : b;
  const ctl = new AbortController(); let sse = "";
  const res = await fetch(follower + "/api/public/status/ha/stream", { signal: ctl.signal });
  const rd = res.body.getReader(); (async () => { try { for (;;) { const { value, done } = await rd.read(); if (done) break; sse += new TextDecoder().decode(value); } } catch {} })();
  for (let i = 0; i < 60 && !sse.includes(mon.json.id); i++) await sleep(500);
  check("check events from the leader reach the follower's live stream", sse.includes(mon.json.id));
  ctl.abort();
  const got = await call(follower, "GET", `/api/monitors/${mon.json.id}`);
  check("monitor is UP, read from the follower", got.json?.monitor?.status === "up", got.json?.monitor?.status);
  await call(A, "PUT", "/api/settings", { brandName: "Propagated" });
  await sleep(7000);
  check("settings propagate to the other instance", (await call(B, "GET", "/api/settings")).json?.brandName === "Propagated");
  // failover
  const before = (await call(follower, "GET", `/api/monitors/${mon.json.id}`)).json.monitor.lastCheckAt;
  leaderProc.kill("SIGKILL"); const t0 = Date.now();
  let took = false; for (let i = 0; i < 90 && !took; i++) { await sleep(500); took = (await health(follower)).leader === true; }
  check("follower takes over after the leader is killed", took, `${Math.round((Date.now() - t0) / 1000)}s`);
  let resumed = false; for (let i = 0; i < 80 && !resumed; i++) { await sleep(500); resumed = (await call(follower, "GET", `/api/monitors/${mon.json.id}`)).json.monitor.lastCheckAt > before; }
  check("checks continue on the new leader", resumed);
  check("backup download explains pg_dump", (await call(follower, "GET", "/api/backup")).status === 501);
  if (failed) for (const p of procs) console.log(p.log.slice(-2500));
} catch (e) { console.log("✗ crashed:", e.message); failed++; for (const p of procs) console.log(p.log.slice(-2500)); }
finally { procs.forEach((p) => p.kill("SIGKILL")); }
console.log(failed ? `${failed} failed` : "HA OK");
process.exit(failed ? 1 : 0);
