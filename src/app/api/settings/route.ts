import type { NextRequest } from "next/server";
import { json, body, withAuth } from "@/lib/api";
import { allSettings, getSetting, setSetting } from "@/lib/settings";
import { encrypt } from "@/lib/secrets";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => json(allSettings()));
export const PUT = withAuth(async (req: NextRequest) => {
  const b = await body<Record<string, unknown>>(req);
  if (b.autoIncidents !== undefined) setSetting("autoIncidents", b.autoIncidents ? "true" : "false");
  if (["minor", "major", "critical"].includes(String(b.autoIncidentImpact))) setSetting("autoIncidentImpact", String(b.autoIncidentImpact));
  if (b.repeatMinutes !== undefined) setSetting("repeatMinutes", String(Math.min(1440, Math.max(0, Math.round(Number(b.repeatMinutes)) || 0))));
  if (b.weeklyDigest !== undefined) setSetting("weeklyDigest", b.weeklyDigest ? "true" : "false");
  if (typeof b.geminiKey === "string") setSetting("geminiKey", b.geminiKey.trim() ? encrypt(b.geminiKey.trim()) : "");
  if (typeof b.geminiModel === "string" && /^[a-zA-Z0-9._-]{3,60}$/.test(b.geminiModel)) setSetting("geminiModel", b.geminiModel);
  if (b.aiEmails !== undefined) setSetting("aiEmails", b.aiEmails ? "true" : "false");
  if (typeof b.brandName === "string") setSetting("brandName", b.brandName.trim().slice(0, 60));
  if (typeof b.brandLogoUrl === "string") setSetting("brandLogoUrl", /^https:\/\//.test(b.brandLogoUrl.trim()) || !b.brandLogoUrl.trim() ? b.brandLogoUrl.trim().slice(0, 300) : getSetting("brandLogoUrl"));
  for (const k of ["hubLat", "hubLon"] as const) if (b[k] !== undefined) { const n = Number(b[k]); setSetting(k, b[k] === "" || b[k] === null ? "" : Number.isFinite(n) && Math.abs(n) <= (k === "hubLat" ? 90 : 180) ? String(n) : getSetting(k)); }
  if (typeof b.hubRegion === "string" && b.hubRegion.trim()) setSetting("hubRegion", b.hubRegion.trim().slice(0, 30));
  if (b.monthlyReport !== undefined) setSetting("monthlyReport", b.monthlyReport ? "true" : "false");
  if (b.aiRootCause !== undefined) setSetting("aiRootCause", b.aiRootCause ? "true" : "false");
  if (["en", "fr"].includes(String(b.aiLanguage))) setSetting("aiLanguage", String(b.aiLanguage));
  return json(allSettings());
});
