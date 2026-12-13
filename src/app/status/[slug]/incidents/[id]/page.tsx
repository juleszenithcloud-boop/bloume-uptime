import { notFound } from "next/navigation";
import { incidentsForPage, pageWithMonitors } from "@/lib/stats";
import { canViewPage } from "@/lib/pageaccess";
import { PublicShell } from "@/components/public-shell";
import { IncidentCard } from "@/components/public-incident";
import { UnlockForm } from "@/components/unlock-form";
export const dynamic = "force-dynamic";

export default async function Incident({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const d = await pageWithMonitors(slug);
  if (!d) notFound();
  if (!(await canViewPage(slug))) return <UnlockForm slug={slug} title={d.page.title} />;
  const i = (await incidentsForPage(d.page.id, d.monitors)).find((x) => x.id === id);
  if (!i) notFound();
  return <PublicShell page={d.page}><IncidentCard i={i} slug={slug} /></PublicShell>;
}
