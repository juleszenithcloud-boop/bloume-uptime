import { db, auditLog } from "@/db";
export function audit(actor: string, action: string, detail = "") {
  try { void db.insert(auditLog).values({ ts: Date.now(), actor, action, detail: detail.slice(0, 300) }).then(() => undefined, () => undefined); } catch {}
}
