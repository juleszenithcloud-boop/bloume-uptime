import { aiHandler } from "@/lib/ai-route";
import { askGemini } from "@/lib/gemini";
export const dynamic = "force-dynamic";
export const POST = aiHandler(async () => ({ ok: true, reply: (await askGemini("Reply with the single word OK.", { temperature: 0 })).trim().slice(0, 40) }));
