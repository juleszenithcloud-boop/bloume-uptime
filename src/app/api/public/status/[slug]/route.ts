import { getStatusPageData } from "@/lib/stats";
import { json, err } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET(_r: Request, { params }: { params: Promise<{ slug: string }> }) {
  const d = await getStatusPageData((await params).slug);
  const res = d ? json(d) : err("Not found", 404);
  res.headers.set("access-control-allow-origin", "*");
  return res;
}
