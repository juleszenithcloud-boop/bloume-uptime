import { notFound } from "next/navigation";
import { db, statusPages } from "@/db";
import { eq } from "drizzle-orm";
import { StatusView } from "@/components/status-view";
import { normalizeOptions } from "@/lib/page-options";
import { publicBase } from "@/lib/subscribers";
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
  if (!p) return { title: "Status" };
  const { favicon } = normalizeOptions(p.options);
  const shown = !p.accessPassword;
  return { title: shown ? `${p.title} — Status` : "Status", description: shown ? p.description : undefined, metadataBase: new URL(publicBase()), ...(favicon && shown ? { icons: { icon: favicon } } : {}) };
}
