// Fills a Bloume Uptime database with SIMULATED data (fictional company "Nimbus") for screenshots and demos.
// Usage: start the app once on an empty DATABASE_PATH (creates the schema), stop it, then:
//   DATABASE_PATH=./demo.db node scripts/demo/seed-demo.mjs
// Then run the app with BU_DISABLE_ENGINE=true so the seeded statuses are not overwritten.
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const file = process.env.DATABASE_PATH;
if (!file) throw new Error("Set DATABASE_PATH");
const db = new Database(file);
db.pragma("foreign_keys = ON");
if (!db.prepare("SELECT name FROM sqlite_master WHERE name='monitors'").get()) throw new Error("Schema missing: start the app once on this DB first.");
for (const t of ["users", "monitors", "status_pages", "incidents", "notification_channels", "maintenances", "audit_log", "settings", "api_keys", "subscribers"]) db.exec(`DELETE FROM ${t}`);

let seed = 20261210;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const id = () => crypto.randomUUID();
const now = Date.now(), DAY = 86400000, MIN = 60000;
const dayKey = (ts) => new Date(ts).toISOString().slice(0, 10);

db.prepare("INSERT INTO users (id,email,password_hash,role,created_at) VALUES (?,?,?,?,?)").run(id(), "demo@nimbus.dev", bcrypt.hashSync("demo-password-123", 10), "admin", now - 120 * DAY);
db.prepare("INSERT INTO users (id,email,password_hash,role,created_at) VALUES (?,?,?,?,?)").run(id(), "sam@nimbus.dev", bcrypt.hashSync("viewer-password-123", 10), "viewer", now - 40 * DAY);

// key, name, type, target, port, base latency ms, jitter, status, bad-day budget, extra
const defs = [
  ["web", "Web App", "http", "https://app.nimbus.dev", null, 142, 30, "up", 2],
  ["site", "Marketing Site", "http", "https://nimbus.dev", null, 96, 18, "up", 1],
  ["api", "REST API", "http", "https://api.nimbus.dev/v1/health", null, 228, 70, "up", 3, { keyword: "ok", slowMs: 350 }],
  ["auth", "Auth Service", "http", "https://auth.nimbus.dev/healthz", null, 118, 25, "up", 1],
  ["hooks", "Webhook Delivery", "http", "https://hooks.nimbus.dev/status", null, 174, 40, "up", 2],
  ["pg", "PostgreSQL Primary", "tcp", "db1.nimbus.dev", 5432, 4, 2, "up", 0],
  ["redis", "Redis Cache", "tcp", "cache1.nimbus.dev", 6379, 3, 1, "up", 1],
  ["edge", "EU-West Gateway", "ping", "gw-eu-west.nimbus.dev", null, 21, 5, "up", 1],
  ["backup", "Nightly Backup", "push", "", null, 0, 0, "up", 0],
  ["mc1", "Survival EU", "tcp", "play.nimbus.gg", 25565, 38, 9, "up", 2],
  ["mc2", "Creative", "tcp", "play.nimbus.gg", 25566, 41, 10, "up", 1],
  ["lobby", "Lobby", "tcp", "play.nimbus.gg", 25567, 35, 8, "up", 1],
  ["bot", "Discord Bot", "http", "https://bot.nimbus.gg/health", null, 310, 90, "down", 4],
  ["store", "Store", "http", "https://store.nimbus.gg", null, 205, 45, "degraded", 1, { slowMs: 400 }],
];
const M = {};
const insM = db.prepare(`INSERT INTO monitors (id,name,type,target,port,keyword,interval_sec,retries,slow_ms,fail_threshold,push_token,status,last_check_at,last_latency,last_error,ssl_expires_at,status_changed_at,created_at)
  VALUES (@id,@name,@type,@target,@port,@keyword,@interval,2,@slow,2,@token,@status,@last,@lat,@err,@ssl,@changed,@created)`);
const insCheck = db.prepare("INSERT INTO checks (monitor_id,ts,up,latency,code,error) VALUES (?,?,?,?,?,?)");
const insDay = db.prepare("INSERT INTO daily_stats (monitor_id,day,total,up,lat_sum) VALUES (?,?,?,?,?)");
const insEv = db.prepare("INSERT INTO events (monitor_id,ts,status,message) VALUES (?,?,?,?)");

const lat = (d, ts) => { const h = new Date(ts).getUTCHours(); return Math.max(1, Math.round(d[5] * (1 + 0.18 * Math.sin(((h - 8) / 24) * 2 * Math.PI)) + (rnd() - 0.5) * 2 * d[6] + (rnd() < 0.02 ? d[5] * 1.6 : 0))); };

db.transaction(() => {
  for (const d of defs) {
    const [key, name, type, target, port, , , status, bad, extra = {}] = d;
    const m = { id: id(), key };
    M[key] = m;
    const last = status === "down" ? 0 : lat(d, now);
    insM.run({ id: m.id, name, type, target, port, keyword: extra.keyword ?? "", interval: type === "push" ? 86400 : 300, slow: extra.slowMs ?? 0, token: crypto.randomBytes(16).toString("hex"), status,
      last: now - 2 * MIN, lat: type === "push" || status === "down" ? null : status === "degraded" ? 487 : last, err: status === "down" ? "connect ECONNREFUSED 10.0.4.17:443" : null,
      ssl: type === "http" ? now + (35 + Math.floor(rnd() * 60)) * DAY : null, changed: now - (status === "up" ? 19 + Math.floor(rnd() * 40) : 2) * (status === "up" ? DAY : 3600000) , created: now - 100 * DAY });
    // daily stats, 90 days
    const badDays = new Set(); while (badDays.size < bad) badDays.add(1 + Math.floor(rnd() * 88));
    const redDay = key === "bot" ? 12 : key === "mc1" ? 33 : key === "api" ? 21 : -1;
    for (let i = 89; i >= 0; i--) {
      const ts = now - i * DAY; const total = i === 0 ? Math.floor(288 * ((now % DAY) / DAY)) + 1 : 288;
      let fail = 0;
      if (badDays.has(i)) fail = 1 + Math.floor(rnd() * 12);
      if (i === redDay) fail = 30 + Math.floor(rnd() * 40);
      if (key === "bot" && i < 2) fail = i === 0 ? Math.floor(total * 0.35) : 20;
      if (type === "push") { insDay.run(m.id, dayKey(ts), 1, 1, 0); continue; }
      insDay.run(m.id, dayKey(ts), total, total - fail, (total - fail) * Math.round(d[5] * (0.9 + rnd() * 0.2)));
    }
    // raw checks: 30d @30min, last 24h @5min
    if (type !== "push") for (let t = now - 30 * DAY; t <= now; t += (t > now - DAY ? 5 : 30) * MIN) {
      const outage = (key === "bot" && t > now - 5 * 3600000) || (key === "api" && t > now - 7 * 3600000 && t < now - 6 * 3600000 + 20 * MIN && false);
      const slow = key === "api" && t > now - 4 * 3600000 && t < now - 50 * MIN ? 1.9 : key === "store" && t > now - 90 * MIN ? 2.2 : 1;
      if (outage) insCheck.run(m.id, t, 0, null, null, "connect ECONNREFUSED 10.0.4.17:443");
      else insCheck.run(m.id, t, 1, Math.round(lat(d, t) * slow), type === "http" ? 200 : null, null);
    }
    insEv.run(m.id, now - 100 * DAY, "up", "First check");
  }
  insEv.run(M.bot.id, now - 5 * 3600000, "down", "connect ECONNREFUSED 10.0.4.17:443");
  insEv.run(M.bot.id, now - 5 * 3600000 - 2 * DAY, "up", "Recovered");
  insEv.run(M.bot.id, now - 5 * 3600000 - 2 * DAY - 40 * MIN, "down", "Unexpected status 502 (expected 200-299)");
  insEv.run(M.store.id, now - 90 * MIN, "degraded", null);
  insEv.run(M.mc1.id, now - 33 * DAY, "down", "Timeout after 10000ms");
  insEv.run(M.mc1.id, now - 33 * DAY + 55 * MIN, "up", "Recovered");
  // push monitor: heartbeat every day
  db.prepare("UPDATE monitors SET last_check_at=? WHERE id=?").run(now - 9 * 3600000, M.backup.id);
})();

// Status pages
const page = (slug, title, description, theme, layout, accent, isHome, footer, groups) => {
  const pid = id();
  db.prepare("INSERT INTO status_pages (id,slug,title,description,logo_url,theme,layout,accent,is_home,footer,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(pid, slug, title, description, "", theme, layout, accent, isHome ? 1 : 0, footer, now - 90 * DAY);
  groups.forEach(([gname, keys], gi) => { const gid = id(); db.prepare("INSERT INTO status_groups (id,page_id,name,position) VALUES (?,?,?,?)").run(gid, pid, gname, gi);
    keys.forEach((k, mi) => db.prepare("INSERT INTO status_group_monitors (id,group_id,monitor_id,position) VALUES (?,?,?,?)").run(id(), gid, M[k].id, mi)); });
  return pid;
};
const nimbus = page("nimbus", "Nimbus Cloud", "Real-time status of the Nimbus platform", "light", "cards", "#4f46e5", true, "© 2026 Nimbus Labs · support@nimbus.dev",
  [["Core platform", ["web", "api", "auth", "hooks"]], ["Data & storage", ["pg", "redis", "backup"]], ["Network", ["edge", "site"]]]);
const orbit = page("orbit", "Orbit Hosting", "Infrastructure status", "dark", "classic", "#3ecf8e", false, "", [["Applications", ["web", "api", "hooks"]], ["Servers", ["pg", "redis", "edge"]]]);
const games = page("games", "Nimbus Games", "Game servers & community services", "midnight", "compact", "#22d3ee", false, "Join us on Discord · discord.gg/nimbus",
  [["Game servers", ["mc1", "mc2", "lobby"]], ["Web & community", ["store", "bot"]]]);

// Incidents
const inc = (title, impact, status, pageId, created, resolved, updates) => {
  const iid = id();
  db.prepare("INSERT INTO incidents (id,title,impact,status,page_id,auto,created_at,resolved_at) VALUES (?,?,?,?,?,0,?,?)").run(iid, title, impact, status, pageId, created, resolved);
  for (const [st, msg, at] of updates) db.prepare("INSERT INTO incident_updates (id,incident_id,status,message,created_at) VALUES (?,?,?,?,?)").run(id(), iid, st, msg, at);
};
inc("Elevated API latency in EU-West", "minor", "monitoring", orbit, now - 4 * 3600000, null, [
  ["investigating", "We are seeing increased response times on the REST API for EU-West customers.", now - 4 * 3600000],
  ["identified", "A noisy neighbour on a shared database node is saturating I/O. We are rebalancing traffic.", now - 3 * 3600000 + 10 * MIN],
  ["monitoring", "Rebalancing is complete and latency is trending down. We continue to monitor.", now - 55 * MIN]]);
inc("Discord bot unreachable", "major", "investigating", games, now - 5 * 3600000, null, [
  ["investigating", "The Discord bot is not responding to health checks. Slash commands are unavailable.", now - 5 * 3600000]]);
inc("Scheduled database failover test", "maintenance", "resolved", nimbus, now - 6 * DAY, now - 6 * DAY + 2 * 3600000, [
  ["investigating", "Planned failover test started. Brief connection resets may occur.", now - 6 * DAY],
  ["resolved", "Failover test completed successfully, no customer impact.", now - 6 * DAY + 2 * 3600000]]);
inc("Webhook deliveries delayed", "minor", "resolved", nimbus, now - 11 * DAY, now - 11 * DAY + 95 * MIN, [
  ["investigating", "Some webhook deliveries are delayed by several minutes.", now - 11 * DAY],
  ["identified", "A queue consumer was stuck after a deploy. Restarting workers.", now - 11 * DAY + 30 * MIN],
  ["resolved", "All queued webhooks have been delivered. Root cause fixed.", now - 11 * DAY + 95 * MIN]]);

db.prepare("INSERT INTO maintenances (id,title,starts_at,ends_at,monitor_ids,created_at) VALUES (?,?,?,?,?,?)").run(id(), "PostgreSQL minor version upgrade", now + 3 * DAY, now + 3 * DAY + 90 * MIN, JSON.stringify([M.pg.id]), now - DAY);

// Channels (obviously fake endpoints)
const ch = (name, type, cfg, events) => db.prepare("INSERT INTO notification_channels (id,name,type,config,enabled,events,created_at) VALUES (?,?,?,?,1,?,?)").run(id(), name, type, JSON.stringify(cfg), events, now - 60 * DAY);
ch("#ops-alerts", "discord", { url: "https://discord.com/api/webhooks/000000000000000000/demo" }, "down,up,ssl");
ch("On-call Telegram", "telegram", { token: "000000:demo", chatId: "-1000000000" }, "down,up");
ch("Status emails", "email", { host: "smtp.nimbus.dev", port: "587", user: "alerts", pass: "demo", from: "status@nimbus.dev", to: "ops@nimbus.dev" }, "down,up,ssl");
ch("PagerDuty bridge", "webhook", { url: "https://hooks.nimbus.dev/pagerduty", secret: "demo" }, "down");

db.prepare("INSERT INTO api_keys (id,name,prefix,key_hash,created_at,last_used_at) VALUES (?,?,?,?,?,?)").run(id(), "Grafana exporter", "bu_live_Zk3q", crypto.randomBytes(16).toString("hex"), now - 30 * DAY, now - 2 * MIN);
const aud = [["demo@nimbus.dev", "login", "203.0.113.4", 3 * MIN], ["demo@nimbus.dev", "POST /api/incidents", "", 4 * 3600000], ["sam@nimbus.dev", "login", "198.51.100.8", 9 * 3600000], ["demo@nimbus.dev", "POST /api/maintenance", "", DAY], ["demo@nimbus.dev", "PUT /api/status-pages/nimbus", "", 2 * DAY]];
for (const [a, ac, dt, ago] of aud) db.prepare("INSERT INTO audit_log (ts,actor,action,detail) VALUES (?,?,?,?)").run(now - ago, a, ac, dt);
db.prepare("INSERT INTO settings (key,value) VALUES ('autoIncidents','true'),('repeatMinutes','60'),('weeklyDigest','true')").run();
for (const e of ["alex@acme.io", "marie@globex.fr", "dev@initech.com"]) db.prepare("INSERT INTO subscribers (id,email,page_id,token,created_at) VALUES (?,?,?,?,?)").run(id(), e, nimbus, crypto.randomBytes(8).toString("hex"), now - 10 * DAY);
console.log("Demo data ready. Login: demo@nimbus.dev / demo-password-123");
