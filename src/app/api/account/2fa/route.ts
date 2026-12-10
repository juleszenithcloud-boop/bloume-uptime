import type { NextRequest } from "next/server";
import QRCode from "qrcode";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { getSessionUser, verifyPassword } from "@/lib/auth";
import { json, err, body, withAuth } from "@/lib/api";
import { generateSecret, otpauthUrl, verifyTotp } from "@/lib/totp";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => { const u = await getSessionUser(); return json({ enabled: !!u?.totpEnabled }); }, { self: true });
export const POST = withAuth(async (req: NextRequest) => {
  const u = await getSessionUser();
  if (!u) return err("Session required", 403);
  const b = await body<{ action?: string; code?: string; password?: string }>(req);
  if (b.action === "setup") {
    if (u.totpEnabled) return err("Already enabled");
    const secret = generateSecret();
    await db.update(users).set({ totpSecret: secret }).where(eq(users.id, u.id));
    const url = otpauthUrl(secret, u.email);
    return json({ secret, url, qr: await QRCode.toDataURL(url, { margin: 1, width: 220 }) });
  }
  if (b.action === "enable") {
    if (!u.totpSecret || !verifyTotp(u.totpSecret, String(b.code ?? ""))) return err("Invalid code", 400);
    await db.update(users).set({ totpEnabled: true }).where(eq(users.id, u.id));
    return json({ ok: true });
  }
  if (b.action === "disable") {
    if (!(await verifyPassword(String(b.password ?? ""), u.passwordHash))) return err("Incorrect password", 403);
    await db.update(users).set({ totpEnabled: false, totpSecret: null }).where(eq(users.id, u.id));
    return json({ ok: true });
  }
  return err("Unknown action");
}, { self: true });
