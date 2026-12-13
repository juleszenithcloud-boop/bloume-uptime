import type { NextRequest } from "next/server";
import { json, body, withAuth } from "@/lib/api";
import { getSetting, setSetting } from "@/lib/settings";
import { normalizeOnCall, onDuty } from "@/lib/alert-rules";
export const dynamic = "force-dynamic";
const current = () => { const onCall = normalizeOnCall(getSetting("oncall")); return { onCall, onDuty: onDuty(onCall), groupSeconds: Number(getSetting("groupSeconds")) }; };
export const GET = withAuth(async () => json(current()));
export const PUT = withAuth(async (req: NextRequest) => {
  const b = await body<{ onCall?: unknown; groupSeconds?: number }>(req);
  if (b.onCall !== undefined) setSetting("oncall", JSON.stringify(normalizeOnCall(b.onCall)));
  if (b.groupSeconds !== undefined) setSetting("groupSeconds", String(Math.min(300, Math.max(0, Math.round(Number(b.groupSeconds)) || 0))));
  return json(current());
});
