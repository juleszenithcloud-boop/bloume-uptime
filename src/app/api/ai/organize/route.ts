import { aiHandler } from "@/lib/ai-route";
import { proposeReorganisation } from "@/lib/ai";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const POST = aiHandler((_b, lang) => proposeReorganisation(lang));
