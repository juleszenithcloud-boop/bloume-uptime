import PDFDocument from "pdfkit";
import { dayKey } from "./utils";
import { getSetting } from "./settings";
import { monthRange, slaRows } from "./reports";

async function fetchLogo(url: string): Promise<Buffer | null> {
  if (!/^https:\/\//.test(url)) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const b = Buffer.from(await r.arrayBuffer());
    const png = b.subarray(0, 4).toString("hex") === "89504e47", jpg = b.subarray(0, 2).toString("hex") === "ffd8";
    return r.ok && (png || jpg) && b.length < 2_000_000 ? b : null;
  } catch { return null; }
}

/** One-page-per-~30-monitors SLA report as a PDF buffer. */
export async function slaPdf(month: string): Promise<Buffer> {
  const { from, to } = monthRange(month);
  const rows = await slaRows(from, to);
  const name = getSetting("brandName") || "Bloume Uptime";
  const logo = await fetchLogo(getSetting("brandLogoUrl"));
  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: `${name} — uptime report ${month}`, Producer: "Bloume Uptime" } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));
  let y = 48;
  if (logo) { try { doc.image(logo, 48, y, { fit: [120, 40] }); } catch {} }
  doc.fillColor("#111").fontSize(22).text(name, logo ? 180 : 48, y, { lineBreak: false });
  doc.fontSize(11).fillColor("#666").text(`Uptime report — ${month}`, logo ? 180 : 48, y + 28, { lineBreak: false });
  y += 70;
  const total = rows.reduce((a, r) => a + r.checks, 0), failed = rows.reduce((a, r) => a + r.failed, 0);
  const overall = total ? (((total - failed) / total) * 100).toFixed(3) : "n/a";
  doc.roundedRect(48, y, 499, 56, 6).fill("#f4f6f8");
  doc.fillColor("#111").fontSize(10).text("Overall availability", 64, y + 12, { lineBreak: false }).fontSize(20).text(`${overall}${total ? " %" : ""}`, 64, y + 26, { lineBreak: false });
  doc.fontSize(10).fillColor("#666").text(`${rows.length} monitors · ${total} checks · ${failed} failed`, 300, y + 24, { lineBreak: false });
  y += 78;
  const cols = [48, 230, 290, 360, 440];
  const head = () => { doc.fillColor("#888").fontSize(9); ["Monitor", "Type", "Uptime", "Failed checks", "Avg latency"].forEach((h, i) => doc.text(h, cols[i], y, { lineBreak: false })); y += 16; doc.moveTo(48, y - 4).lineTo(547, y - 4).strokeColor("#ddd").stroke(); };
  head();
  for (const r of rows) {
    if (y > 770) { doc.addPage(); y = 48; head(); }
    const good = r.uptime == null ? "#888" : r.uptime >= 99.9 ? "#12a150" : r.uptime >= 99 ? "#d68b00" : "#d0143c";
    doc.fillColor("#111").fontSize(10).text(r.name.slice(0, 32), cols[0], y, { lineBreak: false, width: 175 });
    doc.fillColor("#666").text(r.type.toUpperCase(), cols[1], y, { lineBreak: false });
    doc.fillColor(good).text(r.uptime != null ? `${r.uptime.toFixed(3)} %` : "—", cols[2], y, { lineBreak: false });
    doc.fillColor("#444").text(String(r.failed), cols[3], y, { lineBreak: false }).text(r.avgLatency != null ? `${r.avgLatency} ms` : "—", cols[4], y, { lineBreak: false });
    y += 18;
  }
  doc.fillColor("#aaa").fontSize(8).text(`Generated ${dayKey(Date.now())} by Bloume Uptime`, 48, 800, { lineBreak: false });
  doc.end();
  return done;
}
