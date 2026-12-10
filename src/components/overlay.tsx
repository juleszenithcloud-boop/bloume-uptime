"use client";
import { useEffect, useState } from "react";
import { X } from "lucide-react";

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:py-12" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`pop w-full ${wide ? "max-w-3xl" : "max-w-xl"} rounded-xl border border-line bg-panel shadow-2xl`}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5"><h2 className="font-semibold text-fg">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-mute hover:bg-panel2 hover:text-fg"><X className="h-4 w-4" /></button></div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

type T = { id: number; msg: string; ok: boolean };
export const toast = (msg: string, ok = true) => typeof window !== "undefined" && window.dispatchEvent(new CustomEvent("bu-toast", { detail: { msg, ok } }));
export function Toaster() {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    const h = (e: Event) => {
      const { msg, ok } = (e as CustomEvent).detail; const id = Date.now() + Math.random();
      setItems((p) => [...p, { id, msg, ok }]); setTimeout(() => setItems((p) => p.filter((x) => x.id !== id)), 4000);
    };
    window.addEventListener("bu-toast", h); return () => window.removeEventListener("bu-toast", h);
  }, []);
  return (<div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2">{items.map((t) => (
    <div key={t.id} className={`pop rounded-lg border px-4 py-2.5 text-sm shadow-xl ${t.ok ? "border-ok/30 bg-panel text-fg" : "border-bad/40 bg-panel text-bad"}`}>{t.ok ? "✓ " : "✕ "}{t.msg}</div>))}</div>);
}
