import { aiHandler } from "@/lib/ai-route";
import { explainOutage } from "@/lib/rootcause";
export const dynamic = "force-dynamic";
export const POST = aiHandler(async (b, lang) => ({ analysis: await explainOutage(String(b.monitorId ?? ""), lang) }), { editor: true });
