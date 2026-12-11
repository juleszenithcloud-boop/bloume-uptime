"use client";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/cn";
import { LOGO_PX, LOGO_RADIUS, radiusCss, styleVars, type PageStyle } from "@/lib/page-style";
import { UptimeBar } from "./charts";
import { useT } from "./lang";

const chan = (hex: string) => { const n = parseInt(hex.slice(1), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`; };
const bars = (seed: number) => Array.from({ length: 45 }, (_, i) => { const bad = (i * 7 + seed) % 23 === 0; return { day: `d${i}`, total: 100, up: bad ? 82 : 100, level: bad ? "degraded" : "up" }; });
const SAMPLE = [{ name: "Website", status: "up", up: "99.99%" }, { name: "API", status: "up", up: "99.95%" }, { name: "Database", status: "degraded", up: "99.20%" }];

/** Miniature, live-updating rendering of the status page using the real theme variables and style options. */
export function PagePreview({ title, description, logoUrl, theme, layout, accent, style }: { title: string; description: string; logoUrl: string; theme: string; layout: string; accent: string; style: PageStyle }) {
  const t = useT();
  const L = LOGO_PX[style.logo] * 0.7, rad = LOGO_RADIUS[style.logoShape];
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <style>{radiusCss(style, ".pv-root")}</style>
      <div className={cn("pv-root max-h-[460px] overflow-y-auto p-5", `theme-${theme}`, "bg-bg text-fg")} style={{ ["--accent" as string]: chan(accent), ...styleVars(style) }}>
        <header className={cn("mb-4 flex items-center gap-3", style.align === "center" && "flex-col text-center")}>
          {logoUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={logoUrl} alt="" style={{ height: L, width: L, borderRadius: rad }} className="object-contain" />
            : <div style={{ height: L, width: L, borderRadius: rad }} className="flex items-center justify-center bg-accent font-bold text-white">{(title || "A").slice(0, 1).toUpperCase()}</div>}
          <div>{style.showTitle && <div className="text-lg font-semibold tracking-tight">{title || "Acme Status"}</div>}{description && <div className="text-xs text-mute">{description}</div>}</div>
        </header>
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm font-medium text-ok"><CheckCircle2 className="h-4 w-4" />{t("All systems operational")}</div>
        <div className={layout === "cards" ? "grid gap-2 sm:grid-cols-2" : "overflow-hidden rounded-xl border border-line bg-panel"}>
          {SAMPLE.map((m, i) => (
            <div key={m.name} className={cn("px-4 py-3", layout === "cards" ? "rounded-xl border border-line bg-panel" : "border-b border-line last:border-0")}>
              <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-2"><span className={cn("h-2 w-2 rounded-full", m.status === "up" ? "bg-ok" : "bg-warn")} />{m.name}</span>
                <span className="text-xs text-mute">{m.up}</span></div>
              {layout !== "compact" && <div className="mt-2"><UptimeBar days={bars(i * 5)} /></div>}
            </div>))}
        </div>
        <div className="mt-3 flex items-center gap-1 text-[11px] text-mute"><AlertTriangle className="h-3 w-3" />{t("Preview with sample data")}</div>
      </div>
    </div>
  );
}
