import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { db, statusPages } from "@/db";
import { getSessionUser, userCount } from "@/lib/auth";
import { StatusView } from "@/components/status-view";
export const dynamic = "force-dynamic";
export default async function Home() {
  if ((await userCount()) === 0) redirect("/setup");
  const host = ((await headers()).get("host") ?? "").toLowerCase().replace(/:\d+$/, "");
  const [byDomain] = host ? await db.select().from(statusPages).where(eq(statusPages.domain, host)) : [];
  if (byDomain) return <StatusView slug={byDomain.slug} />;
  const [home] = await db.select().from(statusPages).where(eq(statusPages.isHome, true));
  if (home) return <StatusView slug={home.slug} />;
  redirect((await getSessionUser()) ? "/dashboard" : "/login");
}
