"use client";
import { useT } from "./lang";
import { useReadOnly } from "./role";
import { cn } from "@/lib/cn";
import type { ButtonHTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

const field = "w-full rounded-md border border-line bg-panel px-3 py-2 text-sm text-fg placeholder:text-mute/60 outline-none focus:border-accent focus:ring-1 focus:ring-accent/40";
export const Input = (p: InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }) => <input {...p} className={cn(field, p.className)} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cn(field, "font-mono", p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cn(field, p.className)} />;
export const Label = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <label className={cn("block space-y-1.5 text-xs font-medium text-mute", className)}>{children}</label>
);
const variants = {
  primary: "bg-accent text-white shadow-sm hover:brightness-110",
  ghost: "border border-line text-fg hover:bg-panel2",
  danger: "border border-bad/40 text-bad hover:bg-bad/10",
};
export function Button({ variant = "primary", className, safe, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants; safe?: boolean }) {
  const readOnly = useReadOnly();
  if (readOnly && !safe) return null; // viewers get a read-only UI; the API enforces it too
  return <button {...p} className={cn("inline-flex items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition disabled:opacity-50", variants[variant], className)} />;
}
export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div {...p} className={cn("rounded-lg border border-line bg-panel", className)} />
);
const tone = { up: "bg-ok", down: "bg-bad", pending: "bg-mute", paused: "bg-warn", operational: "bg-ok", degraded: "bg-warn", outage: "bg-bad", maintenance: "bg-accent" } as Record<string, string>;
export function StatusDot({ status }: { status: string }) {
  return <span className={cn("inline-block h-2 w-2 rounded-full", tone[status] ?? "bg-mute", status === "down" && "animate-pulse")} />;
}
export function Badge({ status, children }: { status: string; children?: React.ReactNode }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs capitalize text-fg">
      <StatusDot status={status} />{children ?? t(status)}
    </span>
  );
}
export const PageTitle = ({ title, children }: { title: string; children?: React.ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1><div className="flex flex-wrap gap-2">{children}</div></div>
);
export function EmptyState({ icon, title, children }: { icon: string; title: string; children?: React.ReactNode }) {
  return (<div className="flex flex-col items-center gap-2 px-6 py-14 text-center"><div className="text-4xl">{icon}</div><div className="font-medium text-fg">{title}</div><div className="max-w-sm text-sm text-mute">{children}</div></div>);
}
