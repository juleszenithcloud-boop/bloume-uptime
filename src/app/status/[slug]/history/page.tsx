import { notFound } from "next/navigation";
import { incidentsForPage, pageWithMonitors } from "@/lib/stats";
import { canViewPage } from "@/lib/pageaccess";
import { getLang, getT } from "@/lib/i18n-server";
import { PublicShell } from "@/components/public-shell";
import { IncidentCard } from "@/components/public-incident";
import { UnlockForm } from "@/components/unlock-form";
export const dynamic = "force-dynamic";

export default async function History({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ month?: string }> }) {
  const { slug } = await params;
  const d = await pageWithMonitors(slug);
  if (!d) notFound();
  if (!(await canViewPage(slug))) return <UnlockForm slug={slug} title={d.page.title} />;
  const t = await getT();
  const now = new Date().toISOString().slice(0, 7);
  const asked = (await searchParams).month ?? "";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && asked <= now ? asked : now;
  const shift = (n: number) => { const x = new Date(month + "-01T00:00:00Z"); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 7); };
  const list = (await incidentsForPage(d.page.id, d.monitors)).filter((i) => new Date(i.createdAt).toISOString().startsWith(month));
  const title = new Date(month + "-01T00:00:00Z").toLocaleDateString(await getLang(), { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <PublicShell page={d.page}>
      <h1 className="mb-4 text-2xl font-semibold">{t("Incident history")}</h1>
      <nav className="mb-4 flex items-center justify-between text-sm"><a className="text-mute hover:text-fg" href={`?month=${shift(-1)}`}>← {t("Previous month")}</a>
        <b className="capitalize">{title}</b>{month < now ? <a className="text-mute hover:text-fg" href={`?month=${shift(1)}`}>{t("Next month")} →</a> : <span />}</nav>
      {list.length === 0 && <p className="rounded-xl border border-line bg-panel px-5 py-6 text-center text-sm text-mute">{t("No incidents this month")}</p>}
      {list.map((i) => <IncidentCard key={i.id} i={i} slug={slug} />)}
    </PublicShell>
  );
}
