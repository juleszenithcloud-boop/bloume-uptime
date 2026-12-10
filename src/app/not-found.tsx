import Link from "next/link";
import { getT } from "@/lib/i18n-server";
export default async function NotFound() {
  const t = await getT();
  return (<main className="flex min-h-screen flex-col items-center justify-center gap-3 text-center"><div className="text-5xl font-semibold">404</div><p className="text-mute">{t("This page does not exist.")}</p>
    <Link href="/" className="rounded-md bg-accent px-3 py-1.5 text-sm text-white">{t("Go home")}</Link></main>);
}
