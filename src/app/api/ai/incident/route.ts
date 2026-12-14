import { aiHandler } from "@/lib/ai-route";
import { draftIncident } from "@/lib/ai";
export const dynamic = "force-dynamic";
export const POST = aiHandler((b, lang) => draftIncident({ lang, notes: String(b.notes ?? ""), monitorId: b.monitorId ? String(b.monitorId) : undefined, incidentId: b.incidentId ? String(b.incidentId) : undefined, status: b.status ? String(b.status) : undefined }), { editor: true });
