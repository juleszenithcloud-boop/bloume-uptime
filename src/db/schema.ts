import { sqliteTable, text, integer, real, primaryKey } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const now = () => Date.now();

export const users = sqliteTable("users", {
  id: id(), email: text("email").notNull().unique(), passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("admin"), totpSecret: text("totp_secret"), totpEnabled: integer("totp_enabled", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull().$defaultFn(now),
});
export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(), userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(), createdAt: integer("created_at").notNull().default(0), ua: text("ua").notNull().default(""),
});
export const apiKeys = sqliteTable("api_keys", {
  id: id(), name: text("name").notNull(), prefix: text("prefix").notNull(), keyHash: text("key_hash").notNull().unique(), scope: text("scope").notNull().default("full"),
  createdAt: integer("created_at").notNull().$defaultFn(now), lastUsedAt: integer("last_used_at"),
});
export const monitors = sqliteTable("monitors", {
  id: id(), name: text("name").notNull(), type: text("type").notNull(), // http | tcp | ping | push
  target: text("target").notNull().default(""), port: integer("port"),
  method: text("method").notNull().default("GET"), headers: text("headers").notNull().default("{}"), body: text("body").notNull().default(""),
  expectedStatus: text("expected_status").notNull().default("200-299"), keyword: text("keyword").notNull().default(""),
  intervalSec: integer("interval_sec").notNull().default(60), timeoutMs: integer("timeout_ms").notNull().default(10000),
  retries: integer("retries").notNull().default(1), paused: integer("paused", { mode: "boolean" }).notNull().default(false),
  pushToken: text("push_token").notNull().$defaultFn(() => crypto.randomUUID().replace(/-/g, "")),
  status: text("status").notNull().default("pending"), lastCheckAt: integer("last_check_at"), lastLatency: integer("last_latency"),
  lastError: text("last_error"), sslExpiresAt: integer("ssl_expires_at"), statusChangedAt: integer("status_changed_at"),
  maintenanceUntil: integer("maintenance_until"), multi: integer("multi", { mode: "boolean" }).notNull().default(false), tags: text("tags").notNull().default(""), jsonPath: text("json_path").notNull().default(""), jsonExpected: text("json_expected").notNull().default(""),
  failThreshold: integer("fail_threshold").notNull().default(1), failCount: integer("fail_count").notNull().default(0), slowMs: integer("slow_ms").notNull().default(0),
  insecure: integer("insecure", { mode: "boolean" }).notNull().default(false), badKeyword: text("bad_keyword").notNull().default(""),
  basicAuth: text("basic_auth").notNull().default(""), followRedirects: integer("follow_redirects", { mode: "boolean" }).notNull().default(true),
  parentId: text("parent_id").notNull().default(""), watchCert: integer("watch_cert", { mode: "boolean" }).notNull().default(false), watchContent: integer("watch_content", { mode: "boolean" }).notNull().default(false), secHeaders: integer("sec_headers", { mode: "boolean" }).notNull().default(false), certPrint: text("cert_print").notNull().default(""), contentHash: text("content_hash").notNull().default(""), lastInfo: text("last_info").notNull().default(""),
  createdAt: integer("created_at").notNull().$defaultFn(now),
});
export const checks = sqliteTable("checks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  monitorId: text("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
  ts: integer("ts").notNull(), up: integer("up", { mode: "boolean" }).notNull(),
  latency: integer("latency"), code: integer("code"), error: text("error"),
});
export const dailyStats = sqliteTable("daily_stats", {
  monitorId: text("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
  day: text("day").notNull(), total: integer("total").notNull().default(0), up: integer("up").notNull().default(0),
  latSum: integer("lat_sum").notNull().default(0),
}, (t) => ({ pk: primaryKey({ columns: [t.monitorId, t.day] }) }));
export const statusPages = sqliteTable("status_pages", {
  id: id(), slug: text("slug").notNull().unique(), title: text("title").notNull(), description: text("description").notNull().default(""),
  logoUrl: text("logo_url").notNull().default(""),
  theme: text("theme").notNull().default("dark"), layout: text("layout").notNull().default("classic"), accent: text("accent").notNull().default("#7c83ff"),
  domain: text("domain").notNull().default(""), accessPassword: text("access_password").notNull().default(""), footer: text("footer").notNull().default(""), style: text("style").notNull().default("{}"), customCss: text("custom_css").notNull().default(""), options: text("options").notNull().default("{}"), isHome: integer("is_home", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull().$defaultFn(now),
});
export const statusGroups = sqliteTable("status_groups", {
  id: id(), pageId: text("page_id").notNull().references(() => statusPages.id, { onDelete: "cascade" }),
  name: text("name").notNull(), position: integer("position").notNull().default(0),
});
export const statusGroupMonitors = sqliteTable("status_group_monitors", {
  id: id(), groupId: text("group_id").notNull().references(() => statusGroups.id, { onDelete: "cascade" }),
  monitorId: text("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
  position: integer("position").notNull().default(0),
});
export const incidents = sqliteTable("incidents", {
  id: id(), title: text("title").notNull(), impact: text("impact").notNull().default("minor"),
  status: text("status").notNull().default("investigating"), pageId: text("page_id"),
  monitorIds: text("monitor_ids").notNull().default("[]"), postmortem: text("postmortem").notNull().default(""),
  auto: integer("auto", { mode: "boolean" }).notNull().default(false), monitorId: text("monitor_id"),
  createdAt: integer("created_at").notNull().$defaultFn(now), resolvedAt: integer("resolved_at"),
});
export const incidentUpdates = sqliteTable("incident_updates", {
  id: id(), incidentId: text("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  status: text("status").notNull(), message: text("message").notNull(), createdAt: integer("created_at").notNull().$defaultFn(now),
});
export const channels = sqliteTable("notification_channels", {
  id: id(), name: text("name").notNull(), type: text("type").notNull(), // discord|slack|webhook|email
  config: text("config").notNull().default("{}"), enabled: integer("enabled", { mode: "boolean" }).notNull().default(true), events: text("events").notNull().default("down,up,ssl"), options: text("options").notNull().default("{}"),
  createdAt: integer("created_at").notNull().$defaultFn(now),
});

export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }), monitorId: text("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
  ts: integer("ts").notNull(), status: text("status").notNull(), message: text("message"), analysis: text("analysis"),
});
export const auditLog = sqliteTable("audit_log", { id: integer("id").primaryKey({ autoIncrement: true }), ts: integer("ts").notNull(), actor: text("actor").notNull(), action: text("action").notNull(), detail: text("detail").notNull().default("") });
export const maintenances = sqliteTable("maintenances", { id: id(), title: text("title").notNull(), startsAt: integer("starts_at").notNull(), endsAt: integer("ends_at").notNull(), monitorIds: text("monitor_ids").notNull().default("[]"), recurrence: text("recurrence").notNull().default(""), announceHours: integer("announce_hours").notNull().default(0), announced: integer("announced"), createdAt: integer("created_at").notNull().$defaultFn(now) });
export const subscribers = sqliteTable("subscribers", { id: id(), email: text("email").notNull(), pageId: text("page_id").notNull().references(() => statusPages.id, { onDelete: "cascade" }), token: text("token").notNull(), monitorIds: text("monitor_ids").notNull().default("[]"), confirmed: integer("confirmed", { mode: "boolean" }).notNull().default(false), createdAt: integer("created_at").notNull().$defaultFn(now) });
export const alerts = sqliteTable("alerts", { id: id(), monitorId: text("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }), startedAt: integer("started_at").notNull(), token: text("token").notNull(),
  ackedAt: integer("acked_at"), ackedBy: text("acked_by"), stepsSent: integer("steps_sent").notNull().default(0), resolvedAt: integer("resolved_at") });
export const pushSubscriptions = sqliteTable("push_subscriptions", { id: id(), endpoint: text("endpoint").notNull().unique(), p256dh: text("p256dh").notNull(), auth: text("auth").notNull(), userEmail: text("user_email").notNull().default(""), createdAt: integer("created_at").notNull().$defaultFn(now) });
export const externalRefs = sqliteTable("external_refs", { id: id(), channelId: text("channel_id").notNull(), monitorId: text("monitor_id").notNull(), ref: text("ref").notNull() });
export const probes = sqliteTable("probes", { id: id(), name: text("name").notNull(), region: text("region").notNull().default(""), lat: real("lat"), lon: real("lon"), tokenHash: text("token_hash").notNull().unique(), lastSeen: integer("last_seen"), createdAt: integer("created_at").notNull().$defaultFn(now) });
export const probeResults = sqliteTable("probe_results", { monitorId: text("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }), probeId: text("probe_id").notNull(), ts: integer("ts").notNull(),
  up: integer("up", { mode: "boolean" }).notNull(), latency: integer("latency"), error: text("error") }, (t) => ({ pk: primaryKey({ columns: [t.monitorId, t.probeId] }) }));
export const leaderLease = sqliteTable("leader_lease", { id: text("id").primaryKey(), holder: text("holder").notNull(), expiresAt: integer("expires_at").notNull() });
export const deliveries = sqliteTable("deliveries", { id: id(), channelId: text("channel_id").notNull(), channelName: text("channel_name").notNull(), kind: text("kind").notNull(), monitor: text("monitor").notNull(),
  ok: integer("ok", { mode: "boolean" }).notNull(), error: text("error").notNull().default(""), attempts: integer("attempts").notNull().default(1), ts: integer("ts").notNull() });
export const invites = sqliteTable("invites", { tokenHash: text("token_hash").primaryKey(), role: text("role").notNull(), email: text("email").notNull().default(""), expiresAt: integer("expires_at").notNull(), createdAt: integer("created_at").notNull() });
export const settings = sqliteTable("settings", { key: text("key").primaryKey(), value: text("value").notNull() });

export const MIGRATION = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, name TEXT NOT NULL, prefix TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, last_used_at INTEGER);
CREATE TABLE IF NOT EXISTS monitors (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', port INTEGER,
 method TEXT NOT NULL DEFAULT 'GET', headers TEXT NOT NULL DEFAULT '{}', body TEXT NOT NULL DEFAULT '', expected_status TEXT NOT NULL DEFAULT '200-299',
 keyword TEXT NOT NULL DEFAULT '', interval_sec INTEGER NOT NULL DEFAULT 60, timeout_ms INTEGER NOT NULL DEFAULT 10000, retries INTEGER NOT NULL DEFAULT 1,
 paused INTEGER NOT NULL DEFAULT 0, push_token TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', last_check_at INTEGER, last_latency INTEGER,
 last_error TEXT, ssl_expires_at INTEGER, status_changed_at INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS checks (id INTEGER PRIMARY KEY AUTOINCREMENT, monitor_id TEXT NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
 ts INTEGER NOT NULL, up INTEGER NOT NULL, latency INTEGER, code INTEGER, error TEXT);
CREATE INDEX IF NOT EXISTS idx_checks_m_ts ON checks(monitor_id, ts);
CREATE TABLE IF NOT EXISTS daily_stats (monitor_id TEXT NOT NULL REFERENCES monitors(id) ON DELETE CASCADE, day TEXT NOT NULL,
 total INTEGER NOT NULL DEFAULT 0, up INTEGER NOT NULL DEFAULT 0, lat_sum INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (monitor_id, day));
CREATE TABLE IF NOT EXISTS status_pages (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
 logo_url TEXT NOT NULL DEFAULT '', theme TEXT NOT NULL DEFAULT 'dark', layout TEXT NOT NULL DEFAULT 'classic', accent TEXT NOT NULL DEFAULT '#7c83ff', is_home INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS status_groups (id TEXT PRIMARY KEY, page_id TEXT NOT NULL REFERENCES status_pages(id) ON DELETE CASCADE, name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS status_group_monitors (id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES status_groups(id) ON DELETE CASCADE,
 monitor_id TEXT NOT NULL REFERENCES monitors(id) ON DELETE CASCADE, position INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS incidents (id TEXT PRIMARY KEY, title TEXT NOT NULL, impact TEXT NOT NULL DEFAULT 'minor', status TEXT NOT NULL DEFAULT 'investigating',
 page_id TEXT, created_at INTEGER NOT NULL, resolved_at INTEGER);
CREATE TABLE IF NOT EXISTS incident_updates (id TEXT PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE, status TEXT NOT NULL,
 message TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, monitor_id TEXT NOT NULL REFERENCES monitors(id) ON DELETE CASCADE, ts INTEGER NOT NULL, status TEXT NOT NULL, message TEXT);
CREATE INDEX IF NOT EXISTS idx_events_m_ts ON events(monitor_id, ts);
CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS maintenances (id TEXT PRIMARY KEY, title TEXT NOT NULL, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, monitor_ids TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS subscribers (id TEXT PRIMARY KEY, email TEXT NOT NULL, page_id TEXT NOT NULL REFERENCES status_pages(id) ON DELETE CASCADE, token TEXT NOT NULL, confirmed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, UNIQUE(email, page_id));
CREATE TABLE IF NOT EXISTS alerts (id TEXT PRIMARY KEY, monitor_id TEXT NOT NULL REFERENCES monitors(id) ON DELETE CASCADE, started_at INTEGER NOT NULL, token TEXT NOT NULL, acked_at INTEGER, acked_by TEXT, steps_sent INTEGER NOT NULL DEFAULT 0, resolved_at INTEGER);
CREATE TABLE IF NOT EXISTS push_subscriptions (id TEXT PRIMARY KEY, endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, user_email TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS external_refs (id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, monitor_id TEXT NOT NULL, ref TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS probes (id TEXT PRIMARY KEY, name TEXT NOT NULL, region TEXT NOT NULL DEFAULT '', token_hash TEXT NOT NULL UNIQUE, last_seen INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS probe_results (monitor_id TEXT NOT NULL REFERENCES monitors(id) ON DELETE CASCADE, probe_id TEXT NOT NULL, ts INTEGER NOT NULL, up INTEGER NOT NULL, latency INTEGER, error TEXT, PRIMARY KEY (monitor_id, probe_id));
CREATE TABLE IF NOT EXISTS leader_lease (id TEXT PRIMARY KEY, holder TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS deliveries (id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, channel_name TEXT NOT NULL, kind TEXT NOT NULL, monitor TEXT NOT NULL, ok INTEGER NOT NULL, error TEXT NOT NULL DEFAULT '', attempts INTEGER NOT NULL DEFAULT 1, ts INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invites (token_hash TEXT PRIMARY KEY, role TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS notification_channels (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, config TEXT NOT NULL DEFAULT '{}',
 enabled INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
`;
