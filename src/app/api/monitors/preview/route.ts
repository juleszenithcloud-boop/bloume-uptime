import type { NextRequest } from "next/server";
import { monitors } from "@/db";
import { json, err, body, withAuth } from "@/lib/api";
import { parseMonitorInput } from "@/lib/monitor-input";
import { runCheck, type CheckInput } from "@/lib/checks";
export const dynamic = "force-dynamic";
const DEFAULTS = { port: null, method: "GET", headers: "{}", body: "", expectedStatus: "200-299", keyword: "", timeoutMs: 10000, target: "" } satisfies Partial<typeof monitors.$inferSelect>;
/** Runs one check for an unsaved monitor; nothing is stored. */
export const POST = withAuth(async (req: NextRequest) => {
  let v;
  try { v = parseMonitorInput(await body(req)); } catch (e) { return err((e as Error).message); }
  if (v.type === "push") return err("A heartbeat cannot be tested in advance");
  const r = await runCheck({ ...DEFAULTS, ...v } as unknown as CheckInput);
  return json({ up: r.up, latency: r.latency, error: r.error, info: r.info });
}, { editor: true });
