import { eq } from "drizzle-orm";
import { db, subscribers } from "@/db";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (token) await db.update(subscribers).set({ confirmed: true }).where(eq(subscribers.token, token));
  return new Response("<!doctype html><meta charset=utf-8><body style='font-family:sans-serif;text-align:center;margin-top:20vh'><h2>Subscription confirmed.</h2><p>You will receive incident updates by email.</p></body>", { headers: { "content-type": "text/html; charset=utf-8" } });
}
