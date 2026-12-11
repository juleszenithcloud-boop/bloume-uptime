"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "./lang";

/** Subscribes to the page's SSE stream: flashes the monitor that was just checked and refreshes the server data. */
export function LiveStatus({ slug }: { slug: string }) {
  const t = useT();
  const router = useRouter();
  const [live, setLive] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const es = new EventSource(`/api/public/status/${slug}/stream`);
    es.onopen = () => setLive(true);
    es.onerror = () => setLive(false);
    es.onmessage = (m) => {
      const d = JSON.parse(m.data) as { monitorId?: string };
      if (!d.monitorId) return;
      const el = document.querySelector(`[data-mid="${d.monitorId}"]`);
      el?.classList.remove("flash"); void (el as HTMLElement | null)?.offsetWidth; el?.classList.add("flash");
      clearTimeout(timer); timer = setTimeout(() => router.refresh(), 500);
    };
    return () => { es.close(); clearTimeout(timer); };
  }, [slug, router]);
  return <span className="inline-flex items-center gap-1.5 text-xs text-mute"><span className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-ok" : "bg-mute"}`} />{live ? t("Live") : t("Reconnecting…")}</span>;
}
