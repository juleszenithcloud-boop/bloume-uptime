import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as pg from "./schema.pg";

const lit = (v: unknown) => (typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

/** CREATE TABLE/INDEX statements for PostgreSQL, derived from the drizzle schema (idempotent). */
export function pgStatements(): string[] {
  const out: string[] = [];
  // Order tables so that referenced ones come first. The export order cannot be relied on: bundlers sort module namespaces.
  const configs = new Map(Object.values(pg).filter((t) => t instanceof PgTable).map((t) => { const c = getTableConfig(t as PgTable); return [c.name, c] as const; }));
  const ordered: ReturnType<typeof getTableConfig>[] = [];
  const visit = (name: string) => {
    const c = configs.get(name);
    if (!c || ordered.includes(c)) return;
    for (const fk of c.foreignKeys) { const parent = getTableConfig(fk.reference().foreignTable).name; if (parent !== name) visit(parent); }
    ordered.push(c);
  };
  [...configs.keys()].forEach(visit);
  for (const c of ordered) {
    const cols = c.columns.map((col) => {
      let d = `"${col.name}" ${col.getSQLType()}`;
      if (col.primary) d += " PRIMARY KEY";
      else {
        if (col.notNull) d += " NOT NULL";
        if (col.hasDefault && col.default !== undefined) d += ` DEFAULT ${lit(col.default)}`;
        if (col.isUnique) d += " UNIQUE";
      }
      return d;
    });
    for (const pk of c.primaryKeys) cols.push(`PRIMARY KEY (${pk.columns.map((x) => `"${x.name}"`).join(", ")})`);
    for (const fk of c.foreignKeys) {
      const r = fk.reference();
      cols.push(`FOREIGN KEY (${r.columns.map((x) => `"${x.name}"`).join(", ")}) REFERENCES "${getTableConfig(r.foreignTable).name}" (${r.foreignColumns.map((x) => `"${x.name}"`).join(", ")})${fk.onDelete ? ` ON DELETE ${fk.onDelete.toUpperCase()}` : ""}`);
    }
    out.push(`CREATE TABLE IF NOT EXISTS "${c.name}" (${cols.join(", ")})`);
  }
  // Columns added by later versions: CREATE TABLE IF NOT EXISTS leaves existing tables untouched.
  for (const c of ordered) for (const col of c.columns) {
    const def = col.hasDefault && col.default !== undefined ? ` DEFAULT ${lit(col.default)}` : "";
    if (col.primary || col.isUnique || (col.notNull && !def)) continue;
    out.push(`ALTER TABLE "${c.name}" ADD COLUMN IF NOT EXISTS "${col.name}" ${col.getSQLType()}${col.notNull ? " NOT NULL" : ""}${def}`);
  }
  out.push('CREATE INDEX IF NOT EXISTS idx_checks_m_ts ON checks (monitor_id, ts)', 'CREATE INDEX IF NOT EXISTS idx_events_m_ts ON events (monitor_id, ts)');
  return out;
}
