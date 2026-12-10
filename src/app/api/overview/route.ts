import { db, monitors } from "@/db";
import { json, withAuth } from "@/lib/api";
import { getOverview } from "@/lib/overview";
export const dynamic = "force-dynamic";
export const GET = withAuth(async () => { void db; void monitors; return json(await getOverview()); });
