import { notFound } from "next/navigation";
import { db, statusPages } from "@/db";
import { eq } from "drizzle-orm";
import { StatusView } from "@/components/status-view";
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [p] = await db.select().from(statusPages).where(eq(statusPages.slug, slug));
  if (!p) notFound();
  return <StatusView slug={slug} />;
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [p] = await db.select().from(statusPages).where(eq(statusPages.slug, slug));
  return { title: p ? `${p.title} — Status` : "Status" };
}
