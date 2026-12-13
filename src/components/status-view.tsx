import { CheckCircle2, AlertTriangle, XCircle, Wrench } from "lucide-react";
import { getStatusPageData } from "@/lib/stats";
import { Sparkline, UptimeBar } from "./charts";
import { StatusDot } from "./ui";
import { cn } from "@/lib/cn";
import { AutoRefresh } from "./auto-refresh";
import { SubscribeForm } from "./subscribe-form";
import { UnlockForm } from "./unlock-form";
import { LiveStatus } from "./live-status";
import { WorldMap } from "./world-map";
import { canViewPage, pageTitle } from "@/lib/pageaccess";
import { LOGO_PX, LOGO_RADIUS, radiusCss, styleVars } from "@/lib/page-style";
import { getT } from "@/lib/i18n-server";

const BANNER = {
  operational: { t: "All systems operational", c: "border-ok/30 bg-ok/10 text-ok", I: CheckCircle2 },
  degraded: { t: "Partial service disruption", c: "border-warn/30 bg-warn/10 text-warn", I: AlertTriangle },
  outage: { t: "Major outage", c: "border-bad/30 bg-bad/10 text-bad", I: XCircle },
  maintenance: { t: "Scheduled maintenance", c: "border-accent/30 bg-accent/10 text-accent", I: Wrench },
};
const IMPACT: Record<string, string> = { minor: "text-warn", major: "text-orange-500", critical: "text-bad", maintenance: "text-accent" };
const LABEL: Record<string, string> = { investigating: "Investigating", identified: "Identified", monitoring: "Monitoring", resolved: "Resolved" };
type Bar = { day: string; total: number; up: number; level: string };
type Mon = { regions?: { name: string; up: boolean; latency: number | null; lat?: number | null; lon?: number | null }[]; id: string; name: string; status: string; uptime90: number | null; bars: Bar[]; spark: { ts: number; latency: number | null; up: boolean }[] };
const STATE: Record<string, string> = { up: "Operational", degraded: "Degraded", down: "Down", pending: "Pending", paused: "Paused", maintenance: "Maintenance" };

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`; };
const fmtU = (v: number | null) => (v != null ? `${v.toFixed(2)}%` : "—");

function MonitorBlock({ m, layout, t }: { m: Mon; layout: string; t: (k: string) => string }) {
  if (layout === "compact") return (
    <div data-mid={m.id} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-0">
      <div className="flex items-center gap-2.5 text-sm font-medium"><StatusDot status={m.status} />{m.name}</div>
      <div className="flex items-center gap-4 text-sm"><span className="hidden tabular-nums text-mute sm:inline">{fmtU(m.uptime90)}</span>
        <span className={cn("text-xs font-medium", m.status === "up" ? "text-ok" : m.status === "down" ? "text-bad" : m.status === "degraded" ? "text-warn" : "text-mute")}>{t(STATE[m.status] ?? m.status)}</span></div>
    </div>);
  return (
    <div data-mid={m.id} className={cn("px-4 py-4", layout === "cards" ? "" : "border-b border-line last:border-0")}>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-medium"><StatusDot status={m.status} />{m.name}</div>
        <div className="flex items-center gap-3"><Sparkline data={m.spark} className="hidden sm:block" /><span className="w-16 text-right text-sm tabular-nums text-mute">{fmtU(m.uptime90)}</span></div>
      </div>
      {!!m.regions?.length && <div className="mb-2 flex flex-wrap gap-1.5">{m.regions.map((r) => <span key={r.name} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-mute"><StatusDot status={r.up ? "up" : "down"} />{r.name}{r.latency != null ? ` · ${r.latency} ms` : ""}</span>)}</div>}
      <UptimeBar days={m.bars} labels={{ none: t("No data"), uptime: t("uptime"), failed: t("failed") }} />
      <div className="mt-1 flex justify-between text-[11px] text-mute"><span>90 days ago</span><span>{t("Today")}</span></div>
    </div>);
}

export async function StatusView({ slug }: { slug: string }) {
  const t = await getT();
  if (!(await canViewPage(slug))) return <UnlockForm slug={slug} title={await pageTitle(slug)} />;
  const d = await getStatusPageData(slug);
  if (!d) return null;
  const b = BANNER[d.overall];
  const { theme, layout, accent } = d.page;
  const st = d.page.style;
  return (
    <>
    <style dangerouslySetInnerHTML={{ __html: radiusCss(st, ".sp-root") + (d.page.customCss ?? "") }} />
    <div className={cn("sp-root min-h-screen", `theme-${theme}`, "bg-bg text-fg")} style={{ ["--accent" as string]: rgb(accent), ...styleVars(st) }}>
      <div className="glow">
        <main className="mx-auto max-w-3xl px-4 pb-16 pt-12">
          <header className={cn("mb-8 flex items-center gap-4", st.align === "center" && "flex-col text-center")}>
            {d.page.logoUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={d.page.logoUrl} alt="" style={{ height: LOGO_PX[st.logo], width: LOGO_PX[st.logo], borderRadius: LOGO_RADIUS[st.logoShape] }} className="object-contain" />
              : <div style={{ height: LOGO_PX[st.logo], width: LOGO_PX[st.logo], borderRadius: LOGO_RADIUS[st.logoShape] }} className="flex items-center justify-center bg-accent text-lg font-bold text-white">{d.page.title.slice(0, 1).toUpperCase()}</div>}
            <div>{st.showTitle && <h1 className="text-2xl font-semibold tracking-tight">{d.page.title}</h1>}{d.page.description && <p className="text-sm text-mute">{d.page.description}</p>}</div>
          </header>
          <div className={cn("mb-6 flex items-center gap-3 rounded-xl border px-5 py-4 text-lg font-medium", b.c)}><b.I className="h-6 w-6" />{t(b.t)}</div>
          {d.locations.length > 1 && <section className="mb-6 rounded-xl border border-line bg-panel p-4"><WorldMap points={d.locations} /><div className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-mute">{d.locations.map((l) => <span key={l.name} className="inline-flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${l.up ? "bg-ok" : "bg-bad"}`} />{l.name}</span>)}</div></section>}
          {d.activeIncidents.map((i) => (
            <section key={i.id} className="mb-4 rounded-xl border border-line bg-panel p-5">
              <div className="flex items-center justify-between"><h2 className="font-medium">📌 {i.title}</h2><span className={cn("text-xs font-semibold uppercase", IMPACT[i.impact])}>{t(i.impact)}</span></div>
              {i.affected.length > 0 && <p className="mt-1 text-xs text-mute">{t("Affected")} : {i.affected.join(", ")}</p>}
              <ul className="mt-3 space-y-2 text-sm">{i.updates.map((u) => (<li key={u.id}><b>{t(LABEL[u.status])}</b> <span className="text-mute">— {new Date(u.createdAt).toLocaleString("en-GB", { timeZone: "UTC" })} UTC</span><p className="text-mute">{u.message}</p></li>))}</ul>
            </section>
          ))}
          {d.maintenances.map((w) => (
            <section key={w.id} className="mb-4 rounded-xl border border-accent/30 bg-accent/10 p-4 text-sm">
              <div className="font-medium text-accent">🛠 {w.title}</div>
              <div className="text-mute">{w.active ? t("In progress until") : t("Scheduled")} · {new Date(w.startsAt).toLocaleString("en-GB", { timeZone: "UTC" })} → {new Date(w.endsAt).toLocaleString("en-GB", { timeZone: "UTC" })} UTC</div>
            </section>
          ))}
          {d.groups.map((g) => (
            <section key={g.id} className="mb-6">
              <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">{g.name}</h2>
              {layout === "cards" ? (
                <div className="grid gap-3 sm:grid-cols-2">{(g.monitors as Mon[]).map((m) => <div key={m.id} className="rounded-xl border border-line bg-panel shadow-sm"><MonitorBlock t={t} m={m} layout="cards" /></div>)}</div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-line bg-panel shadow-sm">{(g.monitors as Mon[]).map((m) => <MonitorBlock t={t} key={m.id} m={m} layout={layout} />)}</div>
              )}
            </section>
          ))}
          <section>
            <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-mute">{t("Incident history · 14 days")}</h2>
            {d.incidents.length === 0 && <div className="rounded-xl border border-line bg-panel px-5 py-6 text-center text-sm text-mute">{t("No incidents reported 🎉")}</div>}
            {d.incidents.map((i) => (
              <div key={i.id} className="mb-3 rounded-xl border border-line bg-panel p-5 text-sm">
                <div className="flex justify-between"><span className="font-medium">{i.title}</span><span className={cn("text-xs font-semibold uppercase", IMPACT[i.impact])}>{t(i.impact)}</span></div>
                {i.affected.length > 0 && <p className="mt-1 text-xs text-mute">{t("Affected")} : {i.affected.join(", ")}</p>}
                {i.updates.map((u) => <p key={u.id} className="mt-2 text-mute"><b className="text-fg">{t(LABEL[u.status])}</b> · {new Date(u.createdAt).toLocaleString("en-GB", { timeZone: "UTC" })} UTC — {u.message}</p>)}
                {i.postmortem && <div className="mt-3 border-t border-line pt-3"><b>{t("Post-mortem")}</b><p className="mt-1 whitespace-pre-line text-mute">{i.postmortem}</p></div>}
              </div>
            ))}
          </section>
          <div className="mt-10"><SubscribeForm slug={d.page.slug} /></div>
          <footer className="mt-8 space-y-1 text-center text-xs text-mute"><div className="flex justify-center"><LiveStatus slug={d.page.slug} /></div><div><AutoRefresh at={d.generatedAt} /></div>{d.page.footer && <div>{d.page.footer}</div>}<div><a className="hover:text-fg" href={`/api/public/status/${d.page.slug}/feed`}>{t("RSS")}</a> · <a className="hover:text-fg" href={`/api/public/status/${d.page.slug}/ics`}>{t("Maintenance calendar")}</a> {t("· Powered by Bloume Uptime")}</div></footer>
        </main>
      </div>
    </div>
    </>
  );
}
