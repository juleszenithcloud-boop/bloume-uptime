import { json, withAuth } from "@/lib/api";
import { sendPushAll } from "@/lib/push";
export const POST = withAuth(async () => json({ sent: await sendPushAll({ title: "🧪 Bloume Uptime", body: "Push notifications work on this device.", tag: "test" }) }), { admin: true });
