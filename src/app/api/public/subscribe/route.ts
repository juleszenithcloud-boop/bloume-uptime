import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, statusPages, subscribers } from "@/db";
import { json, err, body } from "@/lib/api";
import { rateLimit } from "@/lib/auth";
import { randomToken } from "@/lib/utils";
export async function POST(req: NextRequest) {
  if (!rateLimit("sub:" + (req.headers.get("x-forwarded-for") ?? "l"), 10)) return err("Too many attempts", 429);
  const b = await body<{ slug?: string; email?: string }>(req);
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 200) return err("Invalid email");
  const [p] = await db.select().from(statusPages).where(eq(statusPages.slug, String(b.slug ?? "")));
  if (!p) return err("Not found", 404);
  await db.insert(subscribers).values({ email, pageId: p.id, token: randomToken(16) }).onConflictDoNothing();
  return json({ ok: true });
}
