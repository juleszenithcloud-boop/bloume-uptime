"use client";
import { useState } from "react";
import { Button, Input, Label, Select, Textarea } from "./ui";
import { toast } from "./overlay";
import { useT } from "./lang";
import { formatLinks, parseLinks, type PageOptions } from "@/lib/page-options";

/** File input that turns a small image into a data: URL. */
export function ImageUpload({ onPick, label }: { onPick: (url: string) => void; label: string }) {
  const t = useT();
  return (
    <label className="block cursor-pointer text-xs text-accent hover:underline">{label}
      <input type="file" className="hidden" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/x-icon" onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        if (f.size > 200 * 1024) return void toast(t("Image too large (200 KB maximum)"), false);
        const r = new FileReader();
        r.onload = () => onPick(String(r.result));
        r.readAsDataURL(f);
      }} /></label>
  );
}

export function PageOptionsFields({ value: o, onChange }: { value: PageOptions; onChange: (o: PageOptions) => void }) {
  const t = useT();
  const [links, setLinks] = useState(() => formatLinks(o.links));
  const set = (p: Partial<PageOptions>) => onChange({ ...o, ...p });
  const box = (k: "collapsible" | "showUptime" | "showBars" | "showLatency" | "showAvgLatency", label: string) => (
    <label className="flex items-center gap-2 text-sm text-mute"><input type="checkbox" checked={o[k]} onChange={(e) => set({ [k]: e.target.checked })} />{t(label)}</label>);
  return (
    <div className="space-y-4 rounded-lg border border-line bg-panel2 p-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <Label>{t("Announcement banner")}<Input maxLength={300} value={o.banner} onChange={(e) => set({ banner: e.target.value })} placeholder={t("Leave empty for no banner")} /></Label>
        <Label>{t("Style")}<Select value={o.bannerTone} onChange={(e) => set({ bannerTone: e.target.value as PageOptions["bannerTone"] })}><option value="info">{t("Information")}</option><option value="warn">{t("Warning")}</option></Select></Label>
      </div>
      <div><Label>{t("Favicon URL")}<Input value={o.favicon.startsWith("data:") ? "" : o.favicon} onChange={(e) => set({ favicon: e.target.value })} placeholder={o.favicon.startsWith("data:") ? t("Uploaded image") : "https://…/favicon.png"} /></Label>
        <div className="mt-1 flex items-center gap-3"><ImageUpload label={t("Upload an image")} onPick={(favicon) => set({ favicon })} />{o.favicon && <Button type="button" variant="ghost" onClick={() => set({ favicon: "" })}>{t("Remove")}</Button>}</div></div>
      <div className="grid gap-2 sm:grid-cols-2">{box("showUptime", "Show uptime percentages")}{box("showBars", "Show the 90-day bars")}{box("showLatency", "Show response times")}{o.showLatency && box("showAvgLatency", "Show the 24h average response time")}{box("collapsible", "Collapsible groups")}</div>
      <Label>{t("Footer links (one per line: Label | https://…)")}<Textarea rows={3} value={links} onChange={(e) => { setLinks(e.target.value); set({ links: parseLinks(e.target.value) }); }} placeholder="Support | https://example.com/help" /></Label>
    </div>
  );
}
