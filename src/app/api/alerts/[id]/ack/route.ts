import { getSessionUser } from "@/lib/auth";
import { ackAlert } from "@/lib/escalation";
import { json, err, withAuth } from "@/lib/api";
export const POST = withAuth<{ id: string }>(async (_r, { params }) => {
  const u = await getSessionUser();
  return (await ackAlert({ id: (await params).id }, u?.email ?? "api")) ? json({ ok: true }) : err("Not found", 404);
}, { editor: true });
