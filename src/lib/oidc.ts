// Minimal OpenID Connect sign-in (authorization code + PKCE). Only existing accounts can sign in.
import crypto from "node:crypto";

export const oidcConfig = () => {
  const { OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, PUBLIC_URL } = process.env;
  if (!OIDC_ISSUER || !OIDC_CLIENT_ID || !OIDC_CLIENT_SECRET || !PUBLIC_URL) return null;
  return { issuer: OIDC_ISSUER.replace(/\/$/, ""), clientId: OIDC_CLIENT_ID, secret: OIDC_CLIENT_SECRET, redirect: PUBLIC_URL.replace(/\/$/, "") + "/api/auth/oidc/callback", label: process.env.OIDC_LABEL || "SSO" };
};
type Meta = { issuer: string; authorization_endpoint: string; token_endpoint: string; jwks_uri: string };
export async function discover(issuer: string): Promise<Meta> {
  const r = await fetch(issuer + "/.well-known/openid-configuration", { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("OIDC discovery failed");
  return (await r.json()) as Meta;
}
const part = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString()) as Record<string, unknown>;

/** Check signature, issuer, audience, expiry and nonce; returns the verified email. */
export function verifyIdToken(token: string, keys: (JsonWebKey & { kid?: string })[], expect: { issuer: string; clientId: string; nonce: string }, now = Date.now()): string {
  const [h, p, sig] = token.split(".");
  if (!h || !p || !sig) throw new Error("Invalid ID token");
  const head = part(h), claims = part(p);
  const alg = head.alg === "RS256" ? "RSA-SHA256" : head.alg === "ES256" ? "SHA256" : null;
  if (!alg) throw new Error("Unsupported signature algorithm");
  const jwk = keys.find((k) => (head.kid ? k.kid === head.kid : true) && k.kty === (head.alg === "RS256" ? "RSA" : "EC"));
  if (!jwk) throw new Error("Unknown signing key");
  const key = crypto.createPublicKey({ key: jwk as crypto.JsonWebKeyInput["key"], format: "jwk" });
  if (!crypto.verify(alg, Buffer.from(h + "." + p), head.alg === "ES256" ? { key, dsaEncoding: "ieee-p1363" } : key, Buffer.from(sig, "base64url"))) throw new Error("Invalid signature");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== expect.issuer || !aud.includes(expect.clientId) || (aud.length > 1 && claims.azp !== expect.clientId)) throw new Error("Token meant for someone else");
  if (typeof claims.exp !== "number" || claims.exp * 1000 < now - 60000) throw new Error("Token expired");
  if (claims.nonce !== expect.nonce) throw new Error("Nonce mismatch");
  if (claims.email_verified !== true || typeof claims.email !== "string") throw new Error("Email not verified by the provider");
  return claims.email.toLowerCase();
}
