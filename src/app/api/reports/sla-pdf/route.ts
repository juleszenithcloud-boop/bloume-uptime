import type { NextRequest } from "next/server";
import { err, withAuth } from "@/lib/api";
import { monthRange } from "@/lib/reports";
import { slaPdf } from "@/lib/pdf";
export const dynamic = "force-dynamic";
export const GET = withAuth(async (req: NextRequest) => {
  const month = req.nextUrl.searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
  try { monthRange(month); } catch (e) { return err((e as Error).message); }
  return new Response(new Uint8Array(await slaPdf(month)), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="uptime-report-${month}.pdf"` } });
});
