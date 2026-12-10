"use client";
import { useCallback, useEffect, useState } from "react";
import { detectLang, LANG_COOKIE, translate } from "@/lib/i18n";

const langNow = () => detectLang(document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=(\\w+)`))?.[1], navigator.language);
/** Server error messages are English; translate them with the current UI language. */
export const tError = (m: string) => { const lang = langNow(); const i = m.indexOf(": "); return translate(lang, m) !== m || i < 0 ? translate(lang, m) : `${translate(lang, m.slice(0, i + 2))}${m.slice(i + 2)}`; };

export async function api<T = unknown>(url: string, method = "GET", data?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: data ? { "content-type": "application/json" } : undefined, body: data ? JSON.stringify(data) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(tError((j as { error?: string }).error || `Error ${r.status}`));
  return j as T;
}
export function useApi<T>(url: string, pollMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api<T>(url).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message)), [url]);
  useEffect(() => { load(); if (!pollMs) return; const t = setInterval(load, pollMs); return () => clearInterval(t); }, [load, pollMs]);
  return { data, error, reload: load };
}
