import { getSessionUser } from "@/lib/auth";
import { json, err } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET() {
  const u = await getSessionUser();
  return u ? json({ email: u.email, role: u.role }) : err("Unauthorized", 401);
}
