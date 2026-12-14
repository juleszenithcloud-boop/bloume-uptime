import { withAuth, err } from "@/lib/api";
import { isPg } from "@/db";
import { backupBuffer } from "@/lib/portability";
import { s3Config, s3Put } from "@/lib/s3";
export const dynamic = "force-dynamic";
/** Send a copy to the configured S3 bucket now. */
export const POST = withAuth(async () => {
  if (isPg) return err("Database download is only available with SQLite; use pg_dump with PostgreSQL", 501);
  if (!s3Config()) return err("S3 backup is not configured");
  try { await s3Put(`bloume-uptime-${new Date().toISOString().replace(/[:.]/g, "-")}.db`, new Uint8Array(backupBuffer())); } catch (e) { return err("Send failed: " + (e as Error).message, 502); }
  return new Response(null, { status: 204 });
}, { admin: true });
export const GET = withAuth(async () => {
  if (isPg) return err("Database download is only available with SQLite; use pg_dump with PostgreSQL", 501);
  return new Response(new Uint8Array(backupBuffer()), { headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="bloume-uptime-${new Date().toISOString().slice(0, 10)}.db"` } });
}, { admin: true });
