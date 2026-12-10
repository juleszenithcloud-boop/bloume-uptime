"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "./lang";
export function AutoRefresh({ at }: { at: number }) {
  const router = useRouter();
  const t = useT();
  const [now, setNow] = useState(at);
  useEffect(() => { const t = setInterval(() => { router.refresh(); setNow(Date.now()); }, 60000); return () => clearInterval(t); }, [router]);
  return <span suppressHydrationWarning>{t("Updated")} {new Date(Math.max(at, now)).toISOString().slice(11, 16)} UTC · {t("auto-refreshes every minute")}</span>;
}
