import { ImageResponse } from "next/og";
import { eq } from "drizzle-orm";
import { db, statusPages } from "@/db";
export const dynamic = "force-dynamic";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Status page";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const [p] = await db.select().from(statusPages).where(eq(statusPages.slug, (await params).slug));
  // a password-protected page reveals nothing, not even its name
  const open = p && !p.accessPassword;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 90, background: "#0b0c10", color: "#f4f4f5" }}>
      <div style={{ width: 120, height: 14, borderRadius: 7, background: open ? p.accent : "#7c83ff", marginBottom: 48 }} />
      <div style={{ fontSize: 76, fontWeight: 700 }}>{open ? p.title.slice(0, 60) : "Status"}</div>
      <div style={{ fontSize: 34, color: "#a1a1aa", marginTop: 24 }}>{open ? p.description.slice(0, 120) : "Private status page"}</div>
    </div>, size);
}
