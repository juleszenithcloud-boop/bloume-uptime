"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import { LANG_COOKIE, translate, type Lang } from "@/lib/i18n";

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, set] = useState<Lang>(initial);
  const router = useRouter();
  const setLang = useCallback((l: Lang) => {
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = l;
    set(l); router.refresh();
  }, [router]);
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
export function useT() {
  const { lang } = useContext(Ctx);
  return useCallback((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
}
export function LangSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <div className={`flex gap-1 rounded-lg border border-line p-0.5 ${className}`}>
      {(["en", "fr"] as const).map((l) => (
        <button key={l} onClick={() => setLang(l)} className={`flex-1 rounded-md px-2 py-1 text-[11px] font-medium uppercase ${lang === l ? "bg-accent/20 text-fg" : "text-mute hover:text-fg"}`}>{l}</button>
      ))}
    </div>
  );
}
