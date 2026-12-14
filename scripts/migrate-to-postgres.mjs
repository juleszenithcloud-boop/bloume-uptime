// Copies a SQLite database into an empty PostgreSQL one.
//   1. Start Bloume Uptime once with DATABASE_URL set (it creates the tables), then stop it.
//   2. DATABASE_URL=postgres://… node scripts/migrate-to-postgres.mjs [data/bloume-uptime.db]
//   3. Keep the same APP_SECRET (or data/.secret), or stored keys can no longer be decrypted.
import path from "node:path";
import { pathToFileURL } from "node:url";

const q = (n) => '"' + n.replace(/"/g, '""') + '"';

/** `pg` needs a query(text, params) method. Runs in one transaction; refuses a database that already has accounts. */
export async function migrate(sqlite, pg, log = () => {}) {
  const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name);
  const ordered = [];
  const visit = (t) => { // referenced tables first
    if (ordered.includes(t) || !tables.includes(t)) return;
    for (const fk of sqlite.prepare(`PRAGMA foreign_key_list(${q(t)})`).all()) if (fk.table !== t) visit(fk.table);
    ordered.push(t);
  };
  tables.forEach(visit);
  if (Number((await pg.query('SELECT COUNT(*) AS n FROM "users"')).rows[0].n) > 0) throw new Error("The target database already has accounts: use an empty one");
  await pg.query("BEGIN");
  try {
    const counts = {};
    for (const t of ordered) {
      if (t === "leader_lease") continue;
      const cols = (await pg.query("SELECT column_name AS name, data_type AS type FROM information_schema.columns WHERE table_name = $1 AND table_schema = current_schema()", [t])).rows;
      if (!cols.length) continue;
      const have = sqlite.prepare(`PRAGMA table_info(${q(t)})`).all().map((c) => c.name);
      const use = cols.filter((c) => have.includes(c.name));
      // rows written at start-up (settings) are replaced by the source ones
      await pg.query(`DELETE FROM ${q(t)}`);
      const insert = `INSERT INTO ${q(t)} (${use.map((c) => q(c.name)).join(", ")}) VALUES (${use.map((_, i) => "$" + (i + 1)).join(", ")})`;
      let n = 0;
      for (const row of sqlite.prepare(`SELECT * FROM ${q(t)}`).iterate()) {
        await pg.query(insert, use.map((c) => (c.type === "boolean" && row[c.name] !== null ? !!row[c.name] : row[c.name])));
        n++;
      }
      // continue numbering after the copied rows
      if (use.some((c) => c.name === "id" && c.type === "bigint") && n) await pg.query(`SELECT setval(pg_get_serial_sequence($1, 'id'), (SELECT MAX(id) FROM ${q(t)}))`, [t]);
      counts[t] = n;
      log(`${t}: ${n}`);
    }
    await pg.query("COMMIT");
    return counts;
  } catch (e) { await pg.query("ROLLBACK"); throw e; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const url = process.env.DATABASE_URL;
  if (!/^postgres(ql)?:/.test(url ?? "")) { console.error("Set DATABASE_URL to the PostgreSQL database"); process.exit(1); }
  const { default: Database } = await import("better-sqlite3");
  const { default: pg } = await import("pg");
  const sqlite = new Database(process.argv[2] || "data/bloume-uptime.db", { readonly: true, fileMustExist: true });
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try { await migrate(sqlite, client, console.log); console.log("Done."); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
  finally { await client.end(); sqlite.close(); }
}
