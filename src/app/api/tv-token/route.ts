import type { NextRequest } from "next/server";
import { json, body, withAuth } from "@/lib/api";
import { getSetting, setSetting } from "@/lib/settings";
import { randomToken } from "@/lib/utils";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json({ token: getSetting("tvToken") }), { admin: true });
export const POST = withAuth(async (req: NextRequest) => {
  const b = await body<{ action?: string }>(req);
  setSetting("tvToken", b.action === "disable" ? "" : randomToken(18));
  return json({ token: getSetting("tvToken") });
}, { admin: true });
