import { authProbe, jobsForProbes } from "@/lib/probes";
import { json, err } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const p = await authProbe(req.headers.get("authorization"));
  return p ? json({ probe: p.name, jobs: await jobsForProbes() }) : err("Invalid API key", 401);
}
