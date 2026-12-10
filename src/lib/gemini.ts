import { getSetting } from "./settings";
import { decrypt } from "./secrets";

export class AiError extends Error {}
export const geminiConfigured = () => getSetting("geminiKey") !== "";

/** Call the Gemini REST API with the stored (encrypted) key. */
export async function askGemini(prompt: string, opts: { system?: string; json?: boolean; temperature?: number } = {}): Promise<string> {
  const enc = getSetting("geminiKey");
  if (!enc) throw new AiError("Gemini API key not configured");
  let key: string;
  try { key = decrypt(enc); } catch { throw new AiError("Stored Gemini key cannot be decrypted; enter it again"); }
  const model = getSetting("geminiModel");
  let r: Response;
  try {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        ...(opts.system ? { systemInstruction: { parts: [{ text: opts.system }] } } : {}),
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: opts.temperature ?? 0.4, ...(opts.json ? { responseMimeType: "application/json" } : {}) },
      }),
    });
  } catch (e) { throw new AiError(`Could not reach Gemini: ${(e as Error).name === "TimeoutError" ? "timeout" : (e as Error).message}`); }
  if (!r.ok) {
    let msg = "";
    try { msg = ((await r.json()) as { error?: { message?: string } }).error?.message ?? ""; } catch {}
    throw new AiError(`Gemini error ${r.status}${msg ? `: ${msg.slice(0, 200)}` : ""}`);
  }
  const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text.trim()) throw new AiError("Empty response from Gemini");
  return text;
}

export function parseJson<T = unknown>(text: string): T {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(t) as T; } catch { throw new AiError("Gemini returned invalid JSON; try again"); }
}
