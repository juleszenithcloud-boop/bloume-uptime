/** Extra visual options of a status page, stored as JSON (status_pages.style). Pure + shared by the editor preview and the public page. */
export type PageStyle = { radius: "sharp" | "rounded" | "pill"; font: "sans" | "serif" | "mono"; align: "left" | "center"; logo: "sm" | "md" | "lg"; logoShape: "square" | "rounded" | "circle"; bg: string; showTitle: boolean };
export const DEFAULT_STYLE: PageStyle = { radius: "rounded", font: "sans", align: "left", logo: "md", logoShape: "rounded", bg: "", showTitle: true };
const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);

export function normalizeStyle(raw: unknown): PageStyle {
  let o: Record<string, unknown> = {};
  if (typeof raw === "string") { try { o = JSON.parse(raw) as Record<string, unknown>; } catch { o = {}; } } else if (raw && typeof raw === "object") o = raw as Record<string, unknown>;
  return {
    radius: pick(o.radius, ["sharp", "rounded", "pill"], DEFAULT_STYLE.radius), font: pick(o.font, ["sans", "serif", "mono"], DEFAULT_STYLE.font),
    align: pick(o.align, ["left", "center"], DEFAULT_STYLE.align), logo: pick(o.logo, ["sm", "md", "lg"], DEFAULT_STYLE.logo),
    logoShape: pick(o.logoShape, ["square", "rounded", "circle"], DEFAULT_STYLE.logoShape),
    bg: /^#[0-9a-fA-F]{6}$/.test(String(o.bg)) ? String(o.bg) : "", showTitle: o.showTitle === false ? false : true,
  };
}
const FONTS = { sans: "ui-sans-serif, system-ui, sans-serif", serif: "Georgia, 'Times New Roman', serif", mono: "ui-monospace, 'SF Mono', Menlo, monospace" };
const RADII = { sharp: "2px", rounded: "", pill: "22px" };
export const LOGO_PX = { sm: 32, md: 48, lg: 72 };
export const LOGO_RADIUS = { square: "0", rounded: "12px", circle: "9999px" };
const chan = (hex: string) => { const n = parseInt(hex.slice(1), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`; };

/** Inline style for the page wrapper (font + background override) and a scoped CSS rule for the corner radius. */
export function styleVars(s: PageStyle): Record<string, string> {
  const v: Record<string, string> = { fontFamily: FONTS[s.font] };
  if (s.bg) v["--bg"] = chan(s.bg);
  return v;
}
export function radiusCss(s: PageStyle, scope: string): string {
  const r = RADII[s.radius];
  return r ? `${scope} .rounded-xl, ${scope} .rounded-lg { border-radius: ${r} !important; }` : "";
}
