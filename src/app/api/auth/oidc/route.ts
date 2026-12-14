import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { discover, oidcConfig } from "@/lib/oidc";
import { err } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET() {
  const c = oidcConfig();
  if (!c) return err("Not found", 404);
  const meta = await discover(c.issuer);
  const [state, nonce, verifier] = [0, 1, 2].map(() => crypto.randomBytes(32).toString("base64url"));
  const url = new URL(meta.authorization_endpoint);
  for (const [k, v] of Object.entries({ response_type: "code", client_id: c.clientId, redirect_uri: c.redirect, scope: "openid email", state, nonce, code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" })) url.searchParams.set(k, v);
  const res = NextResponse.redirect(url);
  res.cookies.set("bu_oidc", [state, nonce, verifier].join("."), { httpOnly: true, sameSite: "lax", path: "/api/auth/oidc", maxAge: 600, secure: process.env.COOKIE_SECURE === "true" });
  return res;
}
