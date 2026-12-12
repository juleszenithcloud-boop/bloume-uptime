import { withAuth, err } from "@/lib/api";
import { isPg } from "@/db";
import { backupBuffer } from "@/lib/portability";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => {
  if (isPg) return err("Database download is only available with SQLite; use pg_dump with PostgreSQL", 501);
  return new Response(new Uint8Array(backupBuffer()), { headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="bloume-uptime-${new Date().toISOString().slice(0, 10)}.db"` } });
}, { admin: true });
