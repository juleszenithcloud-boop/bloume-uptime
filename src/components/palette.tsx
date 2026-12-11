"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/lang";

type Item = { label: string; hint: string; href: string };
const PAGES: Item[] = [
  { label: "Overview", hint: "Page", href: "/dashboard" }, { label: "Monitors", hint: "Page", href: "/dashboard/monitors" },
  { label: "Status pages", hint: "Page", href: "/dashboard/status-pages" }, { label: "Incidents", hint: "Page", href: "/dashboard/incidents" },
  { label: "Maintenance", hint: "Page", href: "/dashboard/maintenance" }, { label: "Notifications", hint: "Page", href: "/dashboard/notifications" }, { label: "Probes", hint: "Page", href: "/dashboard/probes" }, { label: "AI assistant", hint: "Page", href: "/dashboard/ai" }, { label: "Security", hint: "Page", href: "/dashboard/security" }, { label: "Settings", hint: "Page", href: "/dashboard/settings" },
];
export function Palette() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [mons, setMons] = useState<Item[]>([]);
  const [sel, setSel] = useState(0);
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } if (e.key === "Escape") setOpen(false); };
    const o = () => setOpen(true);
    window.addEventListener("keydown", k); window.addEventListener("bu-palette", o);
    return () => { window.removeEventListener("keydown", k); window.removeEventListener("bu-palette", o); };
  }, []);
  useEffect(() => {
    if (!open) return;
    setQ(""); setSel(0); setTimeout(() => ref.current?.focus(), 30);
    fetch("/api/monitors").then((r) => r.json()).then((l: { id: string; name: string; target: string }[]) => setMons(l.map((m) => ({ label: m.name, hint: m.target || "Heartbeat", href: `/dashboard/monitors/${m.id}` })))).catch(() => {});
  }, [open]);
  const items = useMemo(() => [...PAGES, ...mons].filter((i) => (i.label + i.hint).toLowerCase().includes(q.toLowerCase())).slice(0, 9), [q, mons]);
  if (!open) return null;
  const go = (i?: Item) => { if (i) { setOpen(false); router.push(i.href); } };
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 p-4 pt-[15vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="pop w-full max-w-lg overflow-hidden rounded-xl border border-line bg-panel shadow-2xl">
        <input ref={ref} value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} placeholder={t("Jump to a page or monitor…")}
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, items.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); } if (e.key === "Enter") go(items[sel]); }}
          className="w-full border-b border-line bg-transparent px-4 py-3.5 text-sm text-fg outline-none placeholder:text-mute" />
        <div className="max-h-80 overflow-y-auto p-1.5">
          {items.length === 0 && <p className="p-4 text-center text-sm text-mute">{t("No result")}</p>}
          {items.map((i, n) => (<button key={i.href} onMouseEnter={() => setSel(n)} onClick={() => go(i)} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${n === sel ? "bg-accent/15 text-fg" : "text-mute"}`}><span className="text-fg">{t(i.label)}</span><span className="max-w-[50%] truncate text-xs">{t(i.hint)}</span></button>))}
        </div>
      </div>
    </div>
  );
}
