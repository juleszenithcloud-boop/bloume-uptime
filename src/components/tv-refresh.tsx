"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
export function TvRefresh() {
  const router = useRouter();
  const [now, setNow] = useState("");
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString());
    tick();
    const a = setInterval(tick, 1000), b = setInterval(() => router.refresh(), 10000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [router]);
  return <span className="tabular-nums" suppressHydrationWarning>{now}</span>;
}
