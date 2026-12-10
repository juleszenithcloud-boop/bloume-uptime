import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { FR, translate, detectLang } from "@/lib/i18n";

const ALLOW = new Set(["API", "GET", "POST", "HEAD", "Discord", "Slack", "Telegram", "ntfy", "RSS", "SSH", "MySQL", "PostgreSQL", "Node", "Ctrl K", "Bloume Uptime", "Minecraft",
  "Authorization: Bearer bu_live_…", "Email (SMTP)", "HTTP(S)", "Ping", "SaaS", "TCP 22", "TCP 25565", "TCP 3306", "TCP 5432", "URL", "Port", "Version"]);
function walk(d: string): string[] {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
}
describe("i18n", () => {
  it("every static t(\"…\") key has a French translation", () => {
    const missing = new Set<string>();
    for (const f of walk(path.resolve(__dirname, "../src"))) {
      for (const m of fs.readFileSync(f, "utf8").matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) {
        const k = JSON.parse(`"${m[1]}"`);
        if (!(k in FR) && !ALLOW.has(k)) missing.add(k);
      }
    }
    expect([...missing]).toEqual([]);
  });
  it("every server error message has a French translation", () => {
    const missing = new Set<string>();
    const skip = new Set(["No heartbeat received"].filter(() => false));
    for (const f of [...walk(path.resolve(__dirname, "../src/app")), ...walk(path.resolve(__dirname, "../src/lib"))]) {
      for (const m of fs.readFileSync(f, "utf8").matchAll(/(?:\berr\(|throw new Error\(|new AiError\(|error: )"((?:[^"\\]|\\.)*)"/g)) {
        const k = JSON.parse(`"${m[1]}"`);
        if (!(k in FR) && !skip.has(k)) missing.add(k);
      }
    }
    expect([...missing]).toEqual([]);
  });
  it("translates with variables and falls back to English", () => {
    expect(translate("fr", "{n} selected", { n: 3 })).toBe("3 sélectionné(s)");
    expect(translate("fr", "unknown key")).toBe("unknown key");
    expect(translate("en", "{n} selected", { n: 3 })).toBe("3 selected");
  });
  it("detects language", () => {
    expect(detectLang(undefined, "fr-FR,fr;q=0.9")).toBe("fr");
    expect(detectLang("en", "fr")).toBe("en");
    expect(detectLang(undefined, "en-US")).toBe("en");
  });
});
