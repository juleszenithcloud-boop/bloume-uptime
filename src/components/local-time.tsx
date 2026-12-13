"use client";
import { useEffect, useState } from "react";
import { useLang } from "./lang";
/** Server renders UTC; the browser then shows the visitor's own time zone. */
export function LocalTime({ at }: { at: number }) {
  const { lang } = useLang();
  const [local, setLocal] = useState("");
  useEffect(() => setLocal(new Date(at).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" })), [at, lang]);
  return <time dateTime={new Date(at).toISOString()} title={new Date(at).toUTCString()}>{local || new Date(at).toLocaleString("en-GB", { timeZone: "UTC" }) + " UTC"}</time>;
}
