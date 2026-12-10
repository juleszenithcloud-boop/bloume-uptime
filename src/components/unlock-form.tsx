"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "./lang";
export function UnlockForm({ slug, title }: { slug: string; title: string }) {
  const t = useT();
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [bad, setBad] = useState(false);
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form className="w-full max-w-sm space-y-4 rounded-xl border border-line bg-panel p-6" onSubmit={async (e) => {
        e.preventDefault();
        const r = await fetch("/api/public/unlock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, password: pw }) });
        if (r.ok) router.refresh(); else setBad(true);
      }}>
        <div className="text-3xl">🔒</div>
        <h1 className="text-lg font-semibold text-fg">{title}</h1>
        <p className="text-sm text-mute">{t("This status page is private. Enter the password to continue.")}</p>
        <input type="password" autoFocus required value={pw} onChange={(e) => setPw(e.target.value)} className="w-full rounded-md border border-line bg-panel2 px-3 py-2 text-sm text-fg outline-none focus:border-accent" />
        {bad && <p className="text-sm text-bad">{t("Incorrect password")}</p>}
        <button className="w-full rounded-md bg-accent px-3 py-2 text-sm font-medium text-white">{t("Unlock")}</button>
      </form>
    </main>
  );
}
