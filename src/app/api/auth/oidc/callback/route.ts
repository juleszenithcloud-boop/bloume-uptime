import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { createSession } from "@/lib/auth";
import { discover, oidcConfig, verifyIdToken } from "@/lib/oidc";
import { audit } from "@/lib/audit";
import { err } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const c = oidcConfig();
  if (!c) return err("Not found", 404);
  const back = (path: string) => { const r = NextResponse.redirect(new URL(path, c.redirect)); r.cookies.delete({ name: "bu_oidc", path: "/api/auth/oidc" }); return r; };
  const [state, nonce, verifier] = (req.cookies.get("bu_oidc")?.value ?? "").split(".");
  const code = req.nextUrl.searchParams.get("code");
  if (!state || !code || req.nextUrl.searchParams.get("state") !== state) return back("/login?error=sso");
  try {
    const meta = await discover(c.issuer);
    const r = await fetch(meta.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: c.redirect, client_id: c.clientId, client_secret: c.secret, code_verifier: verifier }) });
    if (!r.ok) throw new Error("Token exchange failed");
    const { id_token } = (await r.json()) as { id_token?: string };
    const keys = ((await (await fetch(meta.jwks_uri, { signal: AbortSignal.timeout(10000) })).json()) as { keys: JsonWebKey[] }).keys;
    const email = verifyIdToken(id_token ?? "", keys, { issuer: meta.issuer, clientId: c.clientId, nonce });
    const [u] = await db.select().from(users).where(eq(users.email, email));
    // an account protected by our own second factor keeps using it
    if (!u || u.totpEnabled) { audit(email, "SSO refused"); return back("/login?error=sso"); }
    audit(u.email, "login (SSO)");
    await createSession(u.id);
    return back("/dashboard");
  } catch (e) {
    console.error("[oidc]", (e as Error).message);
    return back("/login?error=sso");
  }
}
