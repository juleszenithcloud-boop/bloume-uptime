"use client";
import { useState } from "react";
import { useT } from "./lang";
export function SubscribeForm({ slug, services = [] }: { slug: string; services?: { id: string; name: string }[] }) {
  const t = useT();
  const [email, setEmail] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [state, setState] = useState<"idle" | "ok" | "err">("idle");
  return (
    <form className="mx-auto max-w-sm" onSubmit={async (e) => {
      e.preventDefault();
      const r = await fetch("/api/public/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, email, monitorIds: ids }) });
      setState(r.ok ? "ok" : "err"); if (r.ok) setEmail("");
    }}>
      {state === "ok" ? <p className="w-full text-sm text-ok">✓ {t("Check your inbox to confirm your subscription.")}</p> : <>
        <div className="flex gap-2"><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("Your email for incident updates")} className="min-w-0 flex-1 rounded-md border border-line bg-panel px-3 py-2 text-sm text-fg outline-none focus:border-accent" />
          <button className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white">{t("Subscribe")}</button></div>
        {services.length > 1 && <details className="mt-2 text-xs text-mute"><summary className="cursor-pointer">{t("Only some services (all by default)")}</summary>
          <div className="mt-2 grid grid-cols-2 gap-1">{services.map((s) => <label key={s.id} className="flex items-center gap-2"><input type="checkbox" checked={ids.includes(s.id)} onChange={(e) => setIds(e.target.checked ? [...ids, s.id] : ids.filter((x) => x !== s.id))} />{s.name}</label>)}</div></details>}</>}
      {state === "err" && <span className="text-xs text-bad">!</span>}
    </form>
  );
}
