import { getStatusPageData } from "@/lib/stats";
import { json, err } from "@/lib/api";
import { canViewPage } from "@/lib/pageaccess";
export const dynamic = "force-dynamic";
export async function GET(_r: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  if (!(await canViewPage(slug))) return err("Unauthorized", 401);
  const d = await getStatusPageData(slug);
  const res = d ? json(d) : err("Not found", 404);
  res.headers.set("access-control-allow-origin", "*");
  return res;
}
