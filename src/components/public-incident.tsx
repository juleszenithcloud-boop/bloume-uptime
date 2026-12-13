import { cn } from "@/lib/cn";
import type { incidentsForPage } from "@/lib/stats";
import { getT } from "@/lib/i18n-server";
import { LocalTime } from "./local-time";

const IMPACT: Record<string, string> = { minor: "text-warn", major: "text-orange-500", critical: "text-bad", maintenance: "text-accent" };
const LABEL: Record<string, string> = { investigating: "Investigating", identified: "Identified", monitoring: "Monitoring", resolved: "Resolved" };
export type PublicIncident = Awaited<ReturnType<typeof incidentsForPage>>[number];

export async function IncidentCard({ i, slug, pinned }: { i: PublicIncident; slug: string; pinned?: boolean }) {
  const t = await getT();
  return (
    <section className="mb-3 rounded-xl border border-line bg-panel p-5 text-sm">
      <div className="flex justify-between gap-3"><h2 className="font-medium">{pinned ? "📌 " : ""}<a className="hover:text-accent" href={`/status/${slug}/incidents/${i.id}`}>{i.title}</a></h2>
        <span className={cn("text-xs font-semibold uppercase", IMPACT[i.impact])}>{t(i.impact)}</span></div>
      {i.affected.length > 0 && <p className="mt-1 text-xs text-mute">{t("Affected")} : {i.affected.join(", ")}</p>}
      <ul className="mt-3 space-y-2">{i.updates.map((u) => <li key={u.id}><b>{t(LABEL[u.status])}</b> <span className="text-mute">— <LocalTime at={u.createdAt} /></span><p className="whitespace-pre-line text-mute">{u.message}</p></li>)}</ul>
      {i.postmortem && <div className="mt-3 border-t border-line pt-3"><b>{t("Post-mortem")}</b><p className="mt-1 whitespace-pre-line text-mute">{i.postmortem}</p></div>}
    </section>
  );
}
