import { withAuth } from "@/lib/api";
import { backupBuffer } from "@/lib/portability";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => new Response(new Uint8Array(backupBuffer()), {
  headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="bloume-uptime-${new Date().toISOString().slice(0, 10)}.db"` } }), { admin: true });
