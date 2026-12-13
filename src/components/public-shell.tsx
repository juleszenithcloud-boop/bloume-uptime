import { cn } from "@/lib/cn";
import { normalizeStyle, radiusCss, styleVars } from "@/lib/page-style";
import { getT } from "@/lib/i18n-server";

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`; };

/** Themed frame of the secondary public pages (history, single incident). */
export async function PublicShell({ page, children }: { page: { slug: string; title: string; theme: string; accent: string; style: string; customCss: string }; children: React.ReactNode }) {
  const t = await getT();
  const st = normalizeStyle(page.style);
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: radiusCss(st, ".sp-root") + (page.customCss ?? "") }} />
      <div className={cn("sp-root min-h-screen bg-bg text-fg", `theme-${page.theme}`)} style={{ ["--accent" as string]: rgb(page.accent), ...styleVars(st) }}>
        <main className="mx-auto max-w-3xl px-4 pb-16 pt-12">
          <a className="mb-6 inline-block text-sm text-mute hover:text-fg" href={`/status/${page.slug}`}>← {page.title} · {t("Current status")}</a>
          {children}
        </main>
      </div>
    </>
  );
}
