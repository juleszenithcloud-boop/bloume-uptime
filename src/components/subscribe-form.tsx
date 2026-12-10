"use client";
import { useState } from "react";
import { useT } from "./lang";
export function SubscribeForm({ slug }: { slug: string }) {
  const t = useT();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "ok" | "err">("idle");
  return (
    <form className="mx-auto flex max-w-sm gap-2" onSubmit={async (e) => {
      e.preventDefault();
      const r = await fetch("/api/public/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, email }) });
      setState(r.ok ? "ok" : "err"); if (r.ok) setEmail("");
    }}>
      {state === "ok" ? <p className="w-full text-sm text-ok">✓ {t("Subscribed — you will receive incident updates by email.")}</p> : <>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("Your email for incident updates")} className="min-w-0 flex-1 rounded-md border border-line bg-panel px-3 py-2 text-sm text-fg outline-none focus:border-accent" />
        <button className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white">{t("Subscribe")}</button></>}
      {state === "err" && <span className="text-xs text-bad">!</span>}
    </form>
  );
}
