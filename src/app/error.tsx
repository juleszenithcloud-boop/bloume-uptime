"use client";
import { useT } from "@/components/lang";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return (<main className="flex min-h-screen flex-col items-center justify-center gap-3 text-center"><div className="text-4xl">⚠️</div><h1 className="text-lg font-semibold">{t("Something went wrong")}</h1>
    <button onClick={reset} className="rounded-md bg-accent px-3 py-1.5 text-sm text-white">{t("Try again")}</button></main>);
}
