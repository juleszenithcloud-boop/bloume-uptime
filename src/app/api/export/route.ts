import { withAuth } from "@/lib/api";
import { exportAll } from "@/lib/portability";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => new Response(JSON.stringify(await exportAll(), null, 2), {
  headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="bloume-uptime-export.json"' } }), { admin: true });
