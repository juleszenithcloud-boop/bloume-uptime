import crypto from "node:crypto";
import { notFound } from "next/navigation";
import { getSetting } from "@/lib/settings";
import { getOverview } from "@/lib/overview";
import { TvRefresh } from "@/components/tv-refresh";
import { getT } from "@/lib/i18n-server";
export const dynamic = "force-dynamic";
export const metadata = { title: "Bloume Uptime — TV", robots: { index: false } };

const TONE: Record<string, string> = { up: "border-ok/40 bg-ok/10", degraded: "border-warn/50 bg-warn/10", down: "border-bad/60 bg-bad/15 animate-pulse", maintenance: "border-accent/40 bg-accent/10", paused: "border-line bg-panel", pending: "border-line bg-panel" };
const DOT: Record<string, string> = { up: "bg-ok", degraded: "bg-warn", down: "bg-bad", maintenance: "bg-accent", paused: "bg-mute", pending: "bg-mute" };
const ORDER: Record<string, number> = { down: 0, degraded: 1, maintenance: 2, pending: 3, up: 4, paused: 5 };

/** Public, read-only wall-screen view protected by a secret token (Settings → TV mode). */
export default async function Tv({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const real = getSetting("tvToken");
  const a = Buffer.from(token), b = Buffer.from(real);
  if (!real || a.length !== b.length || !crypto.timingSafeEqual(a, b)) notFound();
  const t = await getT();
  const o = await getOverview();
  const list = [...o.monitors].sort((x, y) => (ORDER[x.status] ?? 9) - (ORDER[y.status] ?? 9) || x.name.localeCompare(y.name));
  const bad = o.down > 0;
  return (
    <main className="min-h-screen bg-bg p-6 text-fg md:p-10">
      <header className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4"><span className={`h-5 w-5 rounded-full ${bad ? "animate-pulse bg-bad" : "bg-ok"}`} />
          <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">{bad ? t("{n} monitor(s) down", { n: o.down }) : t("All systems operational")}</h1></div>
        <div className="text-right text-2xl text-mute md:text-4xl"><TvRefresh /><div className="text-base">{o.uptime != null ? `${o.uptime.toFixed(2)}% · ${t("30d")}` : ""}</div></div>
      </header>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {list.map((m) => (
          <div key={m.id} className={`rounded-2xl border-2 p-5 ${TONE[m.status] ?? TONE.pending}`}>
            <div className="flex items-center gap-3"><span className={`h-3 w-3 shrink-0 rounded-full ${DOT[m.status] ?? "bg-mute"}`} /><span className="truncate text-xl font-semibold md:text-2xl">{m.name}</span></div>
            <div className="mt-3 text-sm text-mute md:text-base">{t(m.status)}{m.lastLatency != null ? ` · ${m.lastLatency} ms` : ""}</div>
            {m.status === "down" && m.lastError && <div className="mt-2 line-clamp-2 text-sm text-bad">{m.lastError}</div>}
          </div>))}
      </div>
    </main>
  );
}
