import type { NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { db, channels } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
export const dynamic = "force-dynamic";
const TYPES = ["discord", "slack", "webhook", "email", "telegram", "ntfy", "sms", "call", "pagerduty", "opsgenie", "github", "jira", "linear", "teams", "mattermost", "googlechat", "gotify", "pushover", "matrix"];
const EVENTS = ["down", "up", "ssl", "slow", "change"];
export const GET = withAuth(async () => json(await db.select().from(channels).orderBy(desc(channels.createdAt))), { admin: true });
export const POST = withAuth(async (req: NextRequest) => {
  const b = await body<{ name?: string; type?: string; config?: Record<string, string>; events?: string[] }>(req);
  if (!b.name || !TYPES.includes(String(b.type))) return err("Invalid name or type");
  const cfg = b.config ?? {};
  if (b.type === "email" ? !cfg.host || !cfg.from || !cfg.to : b.type === "telegram" ? !cfg.token || !cfg.chatId : b.type === "sms" || b.type === "call" ? !cfg.accountSid || !cfg.authToken || !cfg.from || !cfg.to : b.type === "pagerduty" ? !cfg.routingKey : b.type === "opsgenie" ? !cfg.apiKey : b.type === "jira" ? !cfg.domain || !cfg.email || !cfg.token || !cfg.project : b.type === "linear" ? !cfg.token || !cfg.team : b.type === "github" ? !cfg.token || !/^[\w.-]+\/[\w.-]+$/.test(cfg.repo ?? "") : b.type === "gotify" ? !cfg.url || !cfg.token : b.type === "pushover" ? !cfg.token || !cfg.user : b.type === "matrix" ? !cfg.url || !cfg.token || !cfg.room : !cfg.url) return err("Missing configuration");
  const [c] = await db.insert(channels).values({ name: b.name, type: b.type!, config: JSON.stringify(cfg), events: (b.events ?? ["down", "up", "ssl"]).filter((e) => EVENTS.includes(e)).join(",") }).returning();
  return json(c, 201);
});
