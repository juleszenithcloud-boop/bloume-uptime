import type { NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { db, apiKeys } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
import { generateApiKey } from "@/lib/utils";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json(await db.select({ id: apiKeys.id, name: apiKeys.name, prefix: apiKeys.prefix, scope: apiKeys.scope, createdAt: apiKeys.createdAt, lastUsedAt: apiKeys.lastUsedAt }).from(apiKeys).orderBy(desc(apiKeys.createdAt))), { admin: true });
export const POST = withAuth(async (req: NextRequest) => {
  const b = await body<{ name?: string; scope?: string }>(req);
  const name = String(b.name ?? "").trim();
  if (!name) return err("Name is required");
  const k = generateApiKey();
  await db.insert(apiKeys).values({ name, prefix: k.prefix, keyHash: k.hash, scope: b.scope === "read" ? "read" : "full" });
  return json({ key: k.raw }, 201);
});
