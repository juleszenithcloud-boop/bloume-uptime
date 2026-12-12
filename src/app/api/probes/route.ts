import type { NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { db, probes } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
import { createProbe } from "@/lib/probes";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json((await db.select().from(probes).orderBy(desc(probes.createdAt))).map(({ tokenHash, ...p }) => { void tokenHash; return p; })), { admin: true });
export const POST = withAuth(async (req: NextRequest) => {
  const b = await body<{ name?: string; region?: string; lat?: number; lon?: number }>(req);
  if (!b.name?.trim()) return err("Name is required");
  const { probe, token } = await createProbe(b.name, b.region ?? "", b.lat, b.lon);
  return json({ id: probe.id, name: probe.name, region: probe.region, token }, 201);
}, { admin: true });
