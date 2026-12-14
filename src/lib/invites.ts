import { eq, lt } from "drizzle-orm";
import { db, invites, users, transact } from "@/db";
import { asRole, hashPassword } from "./auth";
import { randomToken, sha256 } from "./utils";

const TTL = 7 * 86400000;
/** A single-use sign-up link, valid for seven days. Only the hash of the token is stored. */
export async function createInvite(role: unknown, email = "", now = Date.now()) {
  await db.delete(invites).where(lt(invites.expiresAt, now));
  const token = randomToken(24);
  await db.insert(invites).values({ tokenHash: sha256(token), role: asRole(role), email: email.trim().toLowerCase(), expiresAt: now + TTL, createdAt: now });
  return token;
}
export async function findInvite(token: string, now = Date.now()) {
  const [i] = await db.select().from(invites).where(eq(invites.tokenHash, sha256(token)));
  return i && i.expiresAt >= now ? i : null;
}
export async function acceptInvite(token: string, email: string, password: string) {
  email = email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Invalid email");
  if (password.length < 8) throw new Error("Password must be at least 8 characters");
  const passwordHash = await hashPassword(password);
  return transact(async (db) => {
    // deleting first makes the link single-use even when two requests race
    const [i] = await db.delete(invites).where(eq(invites.tokenHash, sha256(token))).returning();
    if (!i || i.expiresAt < Date.now()) throw new Error("Link expired or invalid");
    if (i.email && i.email !== email) throw new Error("This invitation is for another email address");
    if ((await db.select().from(users).where(eq(users.email, email))).length) throw new Error("Email already in use");
    return (await db.insert(users).values({ email, passwordHash, role: i.role }).returning())[0];
  });
}
