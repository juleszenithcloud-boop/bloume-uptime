import type { NextRequest } from "next/server";
import { json, body, withAuth } from "@/lib/api";
import { createInvite } from "@/lib/invites";
export const dynamic = "force-dynamic";
export const POST = withAuth(async (req: NextRequest) => {
  const b = await body<{ role?: string; email?: string }>(req);
  return json({ path: "/invite/" + (await createInvite(b.role, String(b.email ?? ""))) }, 201);
}, { admin: true });
