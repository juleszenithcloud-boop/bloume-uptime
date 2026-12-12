import { NextResponse } from "next/server";
import { db, dbKind, settings } from "@/db";
import { amLeader, INSTANCE_ID } from "@/lib/leader";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await db.select().from(settings).limit(1);
    return NextResponse.json({ status: "ok", time: new Date().toISOString(), database: dbKind, instance: INSTANCE_ID, leader: amLeader() });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
}
