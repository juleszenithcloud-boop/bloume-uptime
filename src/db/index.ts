// DB abstraction: all app code imports `db` + schema from here. Swapping to PostgreSQL means
// replacing this module (drizzle-orm/node-postgres) and the schema's dialect imports.
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

type DB = BetterSQLite3Database<typeof schema>;
const g = globalThis as unknown as { __bu?: { sqlite: Database.Database; db: DB } };

function init() {
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "bloume-uptime.db");
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(schema.MIGRATION);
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
  addCol("sessions", "ua", "TEXT NOT NULL DEFAULT ''");
  return { sqlite, db: drizzle(sqlite, { schema }) };
}
export function getDb(): DB {
  return (g.__bu ??= init()).db;
}
export function getSqlite(): Database.Database {
  return (g.__bu ??= init()).sqlite;
}
export const db: DB = new Proxy({} as DB, { get: (_t, p) => (getDb() as never)[p] });
export * from "./schema";
