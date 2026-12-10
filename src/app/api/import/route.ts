import type { NextRequest } from "next/server";
import { json, err, body, withAuth } from "@/lib/api";
import { importAll } from "@/lib/portability";
export const POST = withAuth(async (req: NextRequest) => {
  try { return json(await importAll(await body(req))); } catch (e) { return err("Import failed: " + (e as Error).message); }
});
