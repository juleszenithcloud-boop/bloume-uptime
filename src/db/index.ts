// DB abstraction. SQLite (better-sqlite3, default) or PostgreSQL (DATABASE_URL=postgres://…, node-postgres;
// `pglite:` URLs run an in-process Postgres for tests). All app code imports `db` + the tables from here;
// the SQLite table objects are the TypeScript source of truth and are swapped for their pg twins at runtime.
import Database from "better-sqlite3";
import { drizzle as drizzleSqlite, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { sql, type SQL } from "drizzle-orm";
import pg from "pg";

import fs from "node:fs";
import path from "node:path";
import * as sqliteSchema from "./schema";
import * as pgSchema from "./schema.pg";
import { pgStatements } from "./pg-ddl";

type DB = BetterSQLite3Database<typeof sqliteSchema>;
type Kind = "sqlite" | "pg";
const URL_ = process.env.DATABASE_URL ?? "";
export const dbKind: Kind = /^(postgres(ql)?|pglite):/i.test(URL_) ? "pg" : "sqlite";
export const isPg = dbKind === "pg";

type State = { kind: Kind; db: DB; sqlite?: Database.Database; pool?: { end(): Promise<void> }; ready: Promise<void> };
const g = globalThis as unknown as { __bu?: State };

function initSqlite(): State {
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "bloume-uptime.db");
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(sqliteSchema.MIGRATION);
  // additive migrations for databases created by older versions
  const addCol = (table: string, col: string, ddl: string) => {
    const cols = (sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
    if (!cols.includes(col)) sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
  };
  addCol("status_pages", "theme", "TEXT NOT NULL DEFAULT 'dark'");
  addCol("status_pages", "layout", "TEXT NOT NULL DEFAULT 'classic'");
  addCol("status_pages", "accent", "TEXT NOT NULL DEFAULT '#7c83ff'");
  addCol("status_pages", "footer", "TEXT NOT NULL DEFAULT ''");
  addCol("status_pages", "style", "TEXT NOT NULL DEFAULT '{}'");
  addCol("status_pages", "custom_css", "TEXT NOT NULL DEFAULT ''");
  addCol("monitors", "maintenance_until", "INTEGER");
  addCol("incidents", "auto", "INTEGER NOT NULL DEFAULT 0");
  addCol("incidents", "monitor_id", "TEXT");
  addCol("monitors", "fail_threshold", "INTEGER NOT NULL DEFAULT 1");
  addCol("monitors", "fail_count", "INTEGER NOT NULL DEFAULT 0");
  addCol("monitors", "slow_ms", "INTEGER NOT NULL DEFAULT 0");
  addCol("monitors", "insecure", "INTEGER NOT NULL DEFAULT 0");
  addCol("monitors", "bad_keyword", "TEXT NOT NULL DEFAULT ''");
  addCol("monitors", "basic_auth", "TEXT NOT NULL DEFAULT ''");
  addCol("monitors", "follow_redirects", "INTEGER NOT NULL DEFAULT 1");
  addCol("notification_channels", "events", "TEXT NOT NULL DEFAULT 'down,up,ssl'");
  addCol("status_pages", "domain", "TEXT NOT NULL DEFAULT ''");
  addCol("users", "role", "TEXT NOT NULL DEFAULT 'admin'");
  addCol("users", "totp_secret", "TEXT");
  addCol("users", "totp_enabled", "INTEGER NOT NULL DEFAULT 0");
  addCol("sessions", "created_at", "INTEGER NOT NULL DEFAULT 0");
  addCol("subscribers", "confirmed", "INTEGER NOT NULL DEFAULT 0");
  addCol("monitors", "tags", "TEXT NOT NULL DEFAULT ''");
  addCol("monitors", "json_path", "TEXT NOT NULL DEFAULT ''");
  addCol("monitors", "json_expected", "TEXT NOT NULL DEFAULT ''");
  addCol("status_pages", "access_password", "TEXT NOT NULL DEFAULT ''");
  addCol("events", "analysis", "TEXT");
  addCol("probes", "lat", "REAL");
  addCol("probes", "lon", "REAL");
  addCol("monitors", "multi", "INTEGER NOT NULL DEFAULT 0");
  addCol("incidents", "monitor_ids", "TEXT NOT NULL DEFAULT '[]'");
  addCol("incidents", "postmortem", "TEXT NOT NULL DEFAULT ''");
  addCol("maintenances", "recurrence", "TEXT NOT NULL DEFAULT ''");
  addCol("maintenances", "announce_hours", "INTEGER NOT NULL DEFAULT 0");
  addCol("maintenances", "announced", "INTEGER");
  addCol("status_pages", "options", "TEXT NOT NULL DEFAULT '{}'");
  addCol("subscribers", "monitor_ids", "TEXT NOT NULL DEFAULT '[]'");
  addCol("notification_channels", "options", "TEXT NOT NULL DEFAULT '{}'");
  for (const col of ["parent_id", "cert_print", "content_hash", "last_info"]) addCol("monitors", col, "TEXT NOT NULL DEFAULT ''");
  for (const col of ["watch_cert", "watch_content", "sec_headers"]) addCol("monitors", col, "INTEGER NOT NULL DEFAULT 0");
  addCol("api_keys", "scope", "TEXT NOT NULL DEFAULT 'full'");
  addCol("sessions", "ua", "TEXT NOT NULL DEFAULT ''");
  return { kind: "sqlite", sqlite, db: drizzleSqlite(sqlite, { schema: sqliteSchema }), ready: Promise.resolve() };
}

function initPg(): State {
  let db: unknown, pool: State["pool"];
  if (/^pglite:/i.test(URL_)) {
    // in-process Postgres (WASM) for tests; a dev dependency, so it is required lazily and never bundled
    const { PGlite } = process.getBuiltinModule("module").createRequire(path.join(process.cwd(), "noop.js"))("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
    const client = new PGlite();
    db = drizzlePglite(client, { schema: pgSchema });
  } else {
    const p = new pg.Pool({ connectionString: URL_, max: Number(process.env.PG_POOL_MAX) || 10, connectionTimeoutMillis: 10000 });
    p.on("error", (e) => console.error("[pg] pool error:", e.message));
    pool = p;
    db = drizzlePg(p, { schema: pgSchema });
  }
  const d = db as DB;
  type Exec = { execute(q: SQL): Promise<unknown> };
  // One transaction holding an advisory lock, so instances starting together do not race on CREATE TABLE.
  const migrate = () => (d as unknown as { transaction(cb: (tx: Exec) => Promise<void>): Promise<void> }).transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(727274)`);
    for (const stmt of pgStatements()) await tx.execute(sql.raw(stmt));
  });
  // The database may still be starting (docker compose, managed failover): retry for about a minute.
  const ready = (async () => {
    for (let attempt = 1; ; attempt++) {
      try { await migrate(); return; } catch (e) {
        if (attempt >= 30) throw e;
        console.warn(`[pg] database not ready (${((e as { cause?: Error }).cause ?? (e as Error)).message}); retrying…`);
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  })();
  return { kind: "pg", db: d, pool, ready };
}

const state = (): State => (g.__bu ??= isPg ? initPg() : initSqlite());
/** Resolves once the schema exists (immediate for SQLite). Awaited at start-up and by tests. */
export const initDb = () => state().ready;
export const getDb = (): DB => state().db;
export function getSqlite(): Database.Database {
  const s = state();
  if (!s.sqlite) throw new Error("SQLite-only operation on a PostgreSQL database");
  return s.sqlite;
}
export const db: DB = new Proxy({} as DB, { get: (_t, p) => (getDb() as never)[p] });

/** Run `fn` atomically. SQLite: BEGIN/COMMIT around the (synchronous-under-the-hood) queries; PostgreSQL: a real transaction. */
export async function transact<T>(fn: (d: DB) => Promise<T>): Promise<T> {
  const s = state();
  if (s.sqlite) {
    s.sqlite.exec("BEGIN IMMEDIATE");
    try { const r = await fn(s.db); s.sqlite.exec("COMMIT"); return r; } catch (e) { s.sqlite.exec("ROLLBACK"); throw e; }
  }
  return (s.db as unknown as { transaction<R>(cb: (tx: DB) => Promise<R>): Promise<R> }).transaction(fn);
}
/** Raw SELECT returning rows (dialect-independent through drizzle's sql tag). */
export async function sqlRows<T = Record<string, unknown>>(q: SQL): Promise<T[]> {
  const s = state();
  if (s.sqlite) return s.db.all(q) as T[];
  const r = (await (s.db as unknown as { execute(q: SQL): Promise<{ rows: T[] }> }).execute(q));
  return r.rows;
}
export async function closeDb() { const s = g.__bu; if (s?.pool) await s.pool.end(); s?.sqlite?.close(); g.__bu = undefined; }

// Runtime: use the pg twins when running on PostgreSQL (their TypeScript types are the SQLite ones).
const S = (isPg ? pgSchema : sqliteSchema) as typeof sqliteSchema;
export const { users, sessions, apiKeys, monitors, checks, dailyStats, statusPages, statusGroups, statusGroupMonitors, incidents, incidentUpdates, channels, events, auditLog, maintenances, subscribers, alerts, pushSubscriptions, externalRefs, probes, probeResults, leaderLease, settings, deliveries, invites } = S;
export const MIGRATION = sqliteSchema.MIGRATION;
