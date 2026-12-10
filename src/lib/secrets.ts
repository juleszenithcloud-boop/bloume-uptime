import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

let cached: Buffer | null = null;
/** App-level secret used to encrypt stored credentials (e.g. the Gemini API key). `APP_SECRET` env wins; otherwise a random secret is kept beside the DB in `.secret`. */
function masterKey(): Buffer {
  if (cached) return cached;
  let secret = process.env.APP_SECRET;
  if (!secret) {
    const dbp = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "bloume-uptime.db");
    if (dbp === ":memory:") secret = crypto.randomBytes(32).toString("hex");
    else {
      const f = path.join(path.dirname(path.resolve(dbp)), ".secret");
      try { secret = fs.readFileSync(f, "utf8").trim(); } catch { secret = ""; }
      if (!secret) { secret = crypto.randomBytes(32).toString("hex"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, secret, { mode: 0o600 }); }
    }
  }
  return (cached = crypto.createHash("sha256").update(secret).digest());
}
export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", masterKey(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1:${iv.toString("hex")}:${c.getAuthTag().toString("hex")}:${enc.toString("hex")}`;
}
export function decrypt(blob: string): string {
  const [v, iv, tag, enc] = blob.split(":");
  if (v !== "v1" || !iv || !tag || !enc) throw new Error("Invalid secret format");
  const d = crypto.createDecipheriv("aes-256-gcm", masterKey(), Buffer.from(iv, "hex"));
  d.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([d.update(Buffer.from(enc, "hex")), d.final()]).toString("utf8");
}
export const resetSecretCache = () => { cached = null; };
