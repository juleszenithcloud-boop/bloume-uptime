import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser, verifyApiKey } from "./auth";
import { audit } from "./audit";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

type Ctx<P> = { params: Promise<P> };
type Handler<P> = (req: NextRequest, ctx: Ctx<P>) => Promise<Response> | Response;

/** Wrap an admin API route: session cookie (with same-origin check on mutations) or Bearer API key. */
export function withAuth<P = Record<string, never>>(h: Handler<P>, opts: { admin?: boolean; self?: boolean; editor?: boolean } = {}): Handler<P> {
  return async (req, ctx) => {
    const mutating = req.method !== "GET" && req.method !== "HEAD";
    let actor = "api-key";
    const bearer = req.headers.get("authorization");
    if (bearer) {
      const scope = await verifyApiKey(bearer);
      if (!scope) return err("Invalid API key", 401);
      if (scope === "read" && (mutating || opts.admin)) return err("This API key is read-only", 403);
    } else {
      const u = await getSessionUser();
      if (!u) return err("Unauthorized", 401);
      actor = u.email;
      if (mutating) {
        const origin = req.headers.get("origin");
        if (origin && new URL(origin).host !== req.headers.get("host")) return err("Bad origin", 403);
        if (u.role !== "admin" && !opts.self && !(opts.editor && u.role === "editor")) return err("Read-only account", 403);
      }
      if (opts.admin && u.role !== "admin") return err("Admin only", 403);
    }
    try {
      const res = await h(req, ctx);
      if (mutating && res.status < 400) audit(actor, `${req.method} ${new URL(req.url).pathname}`);
      return res;
    } catch (e) {
      return err(e instanceof Error ? e.message : "Server error", 500);
    }
  };
}

export async function body<T = Record<string, unknown>>(req: NextRequest): Promise<T> {
  try { return (await req.json()) as T; } catch { return {} as T; }
}

/** Full API keys, admins and editors may see monitor secrets (they manage them); viewers and read-only keys may not. */
export async function callerIsAdmin(req: NextRequest): Promise<boolean> {
  const bearer = req.headers.get("authorization");
  if (bearer) return (await verifyApiKey(bearer)) === "full";
  const role = (await getSessionUser())?.role;
  return role === "admin" || role === "editor";
}
