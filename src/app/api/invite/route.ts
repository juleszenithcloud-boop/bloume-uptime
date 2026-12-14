import type { NextRequest } from "next/server";
import { json, err, body } from "@/lib/api";
import { createSession, rateLimit } from "@/lib/auth";
import { acceptInvite } from "@/lib/invites";
import { audit } from "@/lib/audit";
export const dynamic = "force-dynamic";
/** Public: the secret is the invitation token itself. */
export async function POST(req: NextRequest) {
  if (!rateLimit("invite:" + (req.headers.get("x-forwarded-for") ?? "l"), 10) || !rateLimit("invite-global", 60)) return err("Too many attempts", 429);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return err("Bad origin", 403);
  const b = await body<{ token?: string; email?: string; password?: string }>(req);
  try {
    const u = await acceptInvite(String(b.token ?? ""), String(b.email ?? ""), String(b.password ?? ""));
    audit(u.email, "invitation accepted", u.role);
    await createSession(u.id);
    return json({ ok: true }, 201);
  } catch (e) { return err((e as Error).message); }
}
