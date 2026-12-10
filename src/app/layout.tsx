import type { Metadata } from "next";
import "./globals.css";
import { LangProvider } from "@/components/lang";
import { getLang } from "@/lib/i18n-server";
export const metadata: Metadata = { title: "Bloume Uptime", description: "Open-source uptime monitoring and status pages" };
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (<html lang={lang} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('bu-theme');if(t)document.documentElement.classList.add('theme-'+t)}catch(e){}" }} /></head><body className="min-h-screen"><LangProvider initial={lang}>{children}</LangProvider></body></html>);
}
