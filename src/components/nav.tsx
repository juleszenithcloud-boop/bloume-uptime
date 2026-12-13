"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BarChart3, Bell, Globe, Shield, Sparkles, Wrench, ExternalLink, FileText, Gauge, LogOut, Settings, Siren } from "lucide-react";
import { cn } from "@/lib/cn";
import { LangSwitch, useT } from "./lang";
import { useEffect, useState } from "react";

const THEMES = ["dark", "midnight", "light"];
function ThemeSwitch() {
  const tr = useT();
  const [t, setT] = useState("dark");
  useEffect(() => setT(localStorage.getItem("bu-theme") || "dark"), []);
  const set = (v: string) => { setT(v); localStorage.setItem("bu-theme", v); const c = document.documentElement.classList; THEMES.forEach((x) => c.remove("theme-" + x)); c.add("theme-" + v); };
  return <div className="flex gap-1 rounded-lg border border-line p-0.5">{THEMES.map((x) => <button key={x} onClick={() => set(x)} className={cn("flex-1 rounded-md px-1.5 py-1 text-[11px] capitalize", t === x ? "bg-accent/20 text-fg" : "text-mute hover:text-fg")}>{tr(x)}</button>)}</div>;
}

const nav = [
  { href: "/dashboard", label: "Overview", I: Gauge, exact: true }, { href: "/dashboard/monitors", label: "Monitors", I: Activity },
  { href: "/dashboard/status-pages", label: "Status pages", I: FileText }, { href: "/dashboard/incidents", label: "Incidents", I: Siren },
  { href: "/dashboard/analytics", label: "Analytics", I: BarChart3 },
  { href: "/dashboard/maintenance", label: "Maintenance", I: Wrench },
  { href: "/dashboard/notifications", label: "Notifications", I: Bell }, { href: "/dashboard/probes", label: "Probes", I: Globe }, { href: "/dashboard/ai", label: "AI assistant", I: Sparkles }, { href: "/dashboard/security", label: "Security", I: Shield }, { href: "/dashboard/settings", label: "Settings", I: Settings },
];
export function Sidebar({ email, role = "admin" }: { email: string; role?: string }) {
  const t = useT();
  const path = usePathname();
  return (
    <aside className="flex flex-col border-b border-line bg-panel p-3 md:sticky md:top-0 md:h-screen md:w-60 md:border-b-0 md:border-r">
      <div className="mb-3 flex items-center gap-2.5 px-2 py-1.5 md:mb-6">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/15 text-accent"><Activity className="h-4 w-4" /></div>
        <span className="font-semibold tracking-tight text-fg">{t("Bloume Uptime")}</span>
      </div>
      <nav className="flex gap-1 overflow-x-auto md:flex-1 md:flex-col">
        {nav.filter((n) => role === "admin" || !["/dashboard/notifications", "/dashboard/settings", "/dashboard/ai", "/dashboard/probes"].includes(n.href)).map((n) => { const on = n.exact ? path === n.href : path.startsWith(n.href);
          return (<Link key={n.href} href={n.href} className={cn("flex items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm", on ? "bg-accent/15 font-medium text-fg" : "text-mute hover:bg-panel2 hover:text-fg")}>
            <n.I className={cn("h-4 w-4", on && "text-accent")} />{t(n.label)}</Link>); })}
      </nav>
      <div className="mt-3 hidden space-y-2 border-t border-line pt-3 md:block">
        <button onClick={() => window.dispatchEvent(new Event("bu-palette"))} className="flex w-full items-center justify-between rounded-lg border border-line px-2.5 py-1.5 text-xs text-mute hover:text-fg"><span>{t("Search…")}</span><kbd className="rounded bg-panel2 px-1.5">{t("Ctrl K")}</kbd></button>
        <ThemeSwitch />
        <LangSwitch />
        <a href="/" target="_blank" className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-mute hover:text-fg"><ExternalLink className="h-3.5 w-3.5" />{t("Public home")}</a>
        <button onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/login"; }} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs text-mute hover:text-fg"><LogOut className="h-3.5 w-3.5" /><span className="truncate">{email}</span></button>
      </div>
    </aside>
  );
}
