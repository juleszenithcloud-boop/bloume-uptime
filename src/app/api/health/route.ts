import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
export const dynamic = "force-dynamic";
export function GET() {
  try {
    getSqlite().prepare("SELECT 1").get();
    return NextResponse.json({ status: "ok", time: new Date().toISOString() });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
}
