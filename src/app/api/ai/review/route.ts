import { aiHandler } from "@/lib/ai-route";
import { reviewWorkspace } from "@/lib/ai";
export const dynamic = "force-dynamic";
export const POST = aiHandler((_b, lang) => reviewWorkspace(lang));
