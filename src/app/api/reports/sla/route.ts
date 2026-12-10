import type { NextRequest } from "next/server";
import { err, withAuth } from "@/lib/api";
import { monthRange, slaRows, toCsv } from "@/lib/reports";
export const dynamic = "force-dynamic";
export const GET = withAuth(async (req: NextRequest) => {
  const month = req.nextUrl.searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
  let range;
  try { range = monthRange(month); } catch (e) { return err((e as Error).message); }
  return new Response(toCsv(await slaRows(range.from, range.to)), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="sla-${month}.csv"` } });
});
