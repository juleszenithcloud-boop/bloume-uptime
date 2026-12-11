import * as wp from "web-push";
// CJS/ESM interop differs between Next bundles, vitest and plain node
const webpush = ((wp as unknown as { default?: typeof wp }).default ?? wp) as typeof wp;
import { eq } from "drizzle-orm";
import { db, pushSubscriptions } from "@/db";
import { getSetting, setSetting } from "./settings";
import { decrypt, encrypt } from "./secrets";

function vapid() {
  const pub = getSetting("vapidPublic"), priv = getSetting("vapidPrivate");
  if (pub && priv) return { publicKey: pub, privateKey: decrypt(priv) };
  const k = webpush.generateVAPIDKeys();
  setSetting("vapidPublic", k.publicKey); setSetting("vapidPrivate", encrypt(k.privateKey));
  return k;
}
export const vapidPublicKey = () => vapid().publicKey;

export type PushMessage = { title: string; body: string; tag?: string; url?: string };
/** Web Push to every subscribed device. Dead subscriptions (404/410) are removed. Never throws. */
export async function sendPushAll(msg: PushMessage): Promise<number> {
  const subs = await db.select().from(pushSubscriptions);
  if (!subs.length) return 0;
  const k = vapid();
  const subject = process.env.PUBLIC_URL || "http://localhost:3000";
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ ...msg, url: msg.url ?? "/dashboard" }), { vapidDetails: { subject, ...k }, TTL: 3600, urgency: "high" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
    }
  }));
  return sent;
}
