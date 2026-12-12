import { ackAlert } from "@/lib/escalation";
export const dynamic = "force-dynamic";
/** Public acknowledge link (secret token in the alert message). */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const ok = token.length >= 16 && await ackAlert({ token }, "ack link");
  return new Response(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><body style="font-family:sans-serif;text-align:center;margin-top:20vh"><h2>${ok ? "✅ Alert acknowledged" : "Link expired or invalid"}</h2><p>${ok ? "Escalation is stopped for this outage." : ""}</p></body>`,
    { status: ok ? 200 : 404, headers: { "content-type": "text/html; charset=utf-8" } });
}
