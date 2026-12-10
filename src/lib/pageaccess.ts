import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, statusPages } from "@/db";
import { sha256 } from "./utils";

export const unlockCookie = (slug: string) => `bu-pg-${slug}`;
/** Cookie value proving the visitor knew the page password (derived from the secret bcrypt hash). */
export const unlockToken = (page: { id: string; accessPassword: string }) => sha256(`${page.id}:${page.accessPassword}`);

/** True when the page is public or the visitor has unlocked it. */
export async function canViewPage(slug: string): Promise<boolean> {
  const [p] = await db.select().from(statusPages).where(eq(statusPages.slug, slug));
  if (!p || !p.accessPassword) return true;
  return (await cookies()).get(unlockCookie(slug))?.value === unlockToken(p);
}

export async function pageTitle(slug: string): Promise<string> {
  const [p] = await db.select().from(statusPages).where(eq(statusPages.slug, slug));
  return p?.title ?? "Status";
}
