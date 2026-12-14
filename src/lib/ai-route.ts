import type { NextRequest } from "next/server";
import { err, json, withAuth, body } from "./api";
import { rateLimit } from "./auth";
import { AiError } from "./gemini";
import { getSetting } from "./settings";

/** Admin-only AI endpoint: rate limited, AI errors mapped to 400 (user-fixable) or 502 (upstream). */
export function aiHandler(fn: (b: Record<string, unknown>, lang: string, req: NextRequest) => Promise<unknown>, opts: { editor?: boolean } = {}) {
  return withAuth(async (req: NextRequest) => {
    if (!rateLimit("ai", 30)) return err("Too many attempts", 429);
    const b = await body<Record<string, unknown>>(req);
    const lang = ["en", "fr"].includes(String(b.lang)) ? String(b.lang) : getSetting("aiLanguage");
    try { return json(await fn(b, lang, req)); }
    catch (e) {
      if (e instanceof AiError) return err(e.message, /not configured|at least one|Not found|decrypted/.test(e.message) ? 400 : 502);
      throw e;
    }
  }, opts.editor ? { editor: true } : { admin: true });
}
