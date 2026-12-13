/** Page-level extras stored as JSON (status_pages.options). Pure: shared by the editor and the public page. */
export type PageOptions = {
  favicon: string; banner: string; bannerTone: "info" | "warn"; collapsible: boolean;
  showUptime: boolean; showBars: boolean; showLatency: boolean; showAvgLatency: boolean;
  links: { label: string; url: string }[];
};
export const DEFAULT_OPTIONS: PageOptions = { favicon: "", banner: "", bannerTone: "info", collapsible: false, showUptime: true, showBars: true, showLatency: true, showAvgLatency: false, links: [] };

/** Web address, site-relative path or an uploaded (data:) image; anything else is dropped. */
export function safeImage(v: unknown): string {
  const s = String(v ?? "").trim();
  if (s.length > 300000) return "";
  return /^(https?:\/\/|\/(?!\/))/i.test(s) || /^data:image\/(png|jpeg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[a-z0-9+/=]+$/i.test(s) ? s : "";
}
const safeLink = (u: string) => /^(https?:\/\/|mailto:)/i.test(u);

export function normalizeOptions(raw: unknown): PageOptions {
  let o: Record<string, unknown> = {};
  if (typeof raw === "string") { try { o = JSON.parse(raw) as Record<string, unknown>; } catch { o = {}; } } else if (raw && typeof raw === "object") o = raw as Record<string, unknown>;
  const links = (Array.isArray(o.links) ? o.links : []).map((l) => ({ label: String(l?.label ?? "").trim().slice(0, 40), url: String(l?.url ?? "").trim().slice(0, 300) }))
    .filter((l) => l.label && safeLink(l.url)).slice(0, 6);
  return {
    favicon: safeImage(o?.favicon), banner: String(o?.banner ?? "").trim().slice(0, 300), bannerTone: o?.bannerTone === "warn" ? "warn" : "info",
    collapsible: o?.collapsible === true, showUptime: o?.showUptime !== false, showBars: o?.showBars !== false, showLatency: o?.showLatency !== false,
    showAvgLatency: o?.showAvgLatency === true, links,
  };
}
/** "Label | https://…" lines, as typed in the editor. */
export const parseLinks = (text: string) => text.split("\n").map((l) => { const i = l.indexOf("|"); return { label: l.slice(0, i).trim(), url: l.slice(i + 1).trim() }; }).filter((l) => l.label && safeLink(l.url));
export const formatLinks = (links: { label: string; url: string }[]) => links.map((l) => `${l.label} | ${l.url}`).join("\n");
