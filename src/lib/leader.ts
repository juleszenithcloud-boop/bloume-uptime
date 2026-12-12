import crypto from "node:crypto";
import { eq, lt, or } from "drizzle-orm";
import { db, isPg, leaderLease } from "@/db";

/** Identity of this process in a multi-instance (PostgreSQL) deployment. */
// Shared through globalThis: the engine and the route handlers live in different bundles.
const g = globalThis as unknown as { __buLeader?: { id: string; leader: boolean } };
const me = (g.__buLeader ??= { id: crypto.randomUUID().slice(0, 8), leader: !isPg });
export const INSTANCE_ID = me.id;
const TTL_MS = 20000;
export const amLeader = () => me.leader;

/**
 * Lease-based leader election: with PostgreSQL several instances can run; only the holder of the lease runs the
 * monitor engine, escalations, digests and housekeeping. The lease is renewed on every engine tick (5 s) and
 * expires after 20 s, so a crashed leader is replaced within ~25 s. SQLite = single instance, always leader.
 */
export async function acquireLeadership(now = Date.now()): Promise<boolean> {
  if (!isPg) return true;
  try {
    const rows = await db.insert(leaderLease).values({ id: "engine", holder: INSTANCE_ID, expiresAt: now + TTL_MS })
      .onConflictDoUpdate({ target: leaderLease.id, set: { holder: INSTANCE_ID, expiresAt: now + TTL_MS }, setWhere: or(eq(leaderLease.holder, INSTANCE_ID), lt(leaderLease.expiresAt, now)) })
      .returning();
    const now_ = rows.length > 0 && rows[0].holder === INSTANCE_ID;
    if (now_ !== me.leader) console.log(`[bloume-uptime] instance ${INSTANCE_ID} ${now_ ? "became the leader (runs the monitor engine)" : "is now a follower"}`);
    return (me.leader = now_);
  } catch (e) {
    console.error("[leader] election failed:", (e as Error).message);
    return (me.leader = false);
  }
}
/** Give the lease up on graceful shutdown so a follower takes over immediately. */
export async function releaseLeadership() {
  if (!isPg || !me.leader) return;
  me.leader = false;
  try { await db.delete(leaderLease).where(eq(leaderLease.holder, INSTANCE_ID)); } catch {}
}
