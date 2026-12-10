import { FR_DICT } from "./fr";
export type Lang = "en" | "fr";
export const LANGS: Lang[] = ["en", "fr"];
export const LANG_COOKIE = "bu-lang";

/** French dictionary. Keys are the English source strings; missing keys fall back to English. */
export const FR: Record<string, string> = FR_DICT;

export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let s = lang === "fr" ? FR[key] ?? key : key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
  return s;
}
export function detectLang(cookie?: string | null, accept?: string | null): Lang {
  if (cookie === "fr" || cookie === "en") return cookie;
  return /^\s*fr\b/i.test(accept ?? "") ? "fr" : "en";
}
