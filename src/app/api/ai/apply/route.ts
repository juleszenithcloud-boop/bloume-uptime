import { aiHandler } from "@/lib/ai-route";
import { applyProposal } from "@/lib/ai";
export const dynamic = "force-dynamic";
export const POST = aiHandler((b) => applyProposal(b.proposal, { monitors: b.applyMonitors !== false, pages: b.applyPages !== false }));
