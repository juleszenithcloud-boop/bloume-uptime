import { cookies, headers } from "next/headers";
import bcrypt from "bcryptjs";
import { eq, count } from "drizzle-orm";
import { db, users, sessions, apiKeys } from "@/db";
import { randomToken, sha256 } from "./utils";

export const COOKIE = "bu_session";
const TTL = 7 * 86400 * 1000;

export async function userCount() {
  const [r] = await db.select({ n: count() }).from(users);
  return r?.n ?? 0;
}
export const hashPassword = (p: string) => bcrypt.hash(p, 11);
export const verifyPassword = (p: string, h: string) => bcrypt.compare(p, h);

export async function createSession(userId: string) {
  const token = randomToken();
  await db.insert(sessions).values({ id: sha256(token), userId, expiresAt: Date.now() + TTL, createdAt: Date.now(), ua: ((await headers()).get("user-agent") ?? "").slice(0, 160) });
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: TTL / 1000,
    secure: process.env.COOKIE_SECURE === "true",
  });
}
export async function currentSessionId() {
  const t = (await cookies()).get(COOKIE)?.value;
  return t ? sha256(t) : null;
}
export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db.delete(sessions).where(eq(sessions.id, sha256(t)));
  jar.delete(COOKIE);
}
export async function getSessionUser() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (!t) return null;
  const [s] = await db.select().from(sessions).where(eq(sessions.id, sha256(t)));
  if (!s || s.expiresAt < Date.now()) return null;
  const [u] = await db.select().from(users).where(eq(users.id, s.userId));
  return u ?? null;
}
export const ROLES = ["admin", "editor", "viewer"] as const;
export const asRole = (v: unknown) => (ROLES.includes(v as (typeof ROLES)[number]) ? (v as (typeof ROLES)[number]) : "viewer");

/** The key's scope ("full" or "read"), or null when it is not a valid key. */
export async function verifyApiKey(header: string | null) {
  const raw = header?.startsWith("Bearer ") ? header.slice(7).trim() : null;
  if (!raw || !raw.startsWith("bu_live_")) return null;
  const [k] = await db.select().from(apiKeys).where(eq(apiKeys.keyHash, sha256(raw)));
  if (!k) return null;
  await db.update(apiKeys).set({ lastUsedAt: Date.now() }).where(eq(apiKeys.id, k.id));
  return k.scope === "read" ? ("read" as const) : ("full" as const);
}

const attempts = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max = 8, windowMs = 60000) {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.reset < now) { attempts.set(key, { n: 1, reset: now + windowMs }); return true; }
  a.n++;
  return a.n <= max;
}
