import { describe, it, expect, vi, afterEach } from "vitest";
import { eq } from "drizzle-orm";
import { db, monitors, statusPages } from "@/db";
import { encrypt, decrypt } from "@/lib/secrets";
import { allSettings, setSetting } from "@/lib/settings";
import { askGemini, parseJson, AiError } from "@/lib/gemini";
import { proposeReorganisation, applyProposal, draftIncident, polishIncidentEmail, cleanEmailBody, validateProposal, safeUrl, reviewWorkspace } from "@/lib/ai";
import { savePage } from "@/lib/pages";

const calls: { url: string; headers: Record<string, string>; body: string }[] = [];
function fakeGemini(answer: unknown) {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), headers: init.headers as Record<string, string>, body: String(init.body) });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof answer === "string" ? answer : JSON.stringify(answer) }] } }] }), { status: 200 });
  }));
}
afterEach(() => { vi.unstubAllGlobals(); calls.length = 0; });

describe("secrets & settings", () => {
  it("encrypts with AES-GCM and refuses tampering", () => {
    const blob = encrypt("AIzaSecretKey");
    expect(blob.startsWith("v1:")).toBe(true);
    expect(blob).not.toContain("AIzaSecretKey");
    expect(decrypt(blob)).toBe("AIzaSecretKey");
    const parts = blob.split(":"); parts[3] = "00" + parts[3].slice(2);
    expect(() => decrypt(parts.join(":"))).toThrow();
  });
  it("never exposes the stored key to the browser", () => {
    setSetting("geminiKey", encrypt("AIzaSecretKey"));
    const s = allSettings();
    expect(JSON.stringify(s)).not.toContain("AIza");
    expect(JSON.stringify(s)).not.toContain("v1:");
    expect(s.geminiConfigured).toBe(true);
  });
});

describe("gemini client", () => {
  it("sends the key in a header (not the URL) and parses the answer", async () => {
    fakeGemini({ ok: 1 });
    expect(parseJson(await askGemini("hi", { json: true }))).toEqual({ ok: 1 });
    expect(calls[0].url).toContain("generativelanguage.googleapis.com");
    expect(calls[0].url).not.toContain("AIza");
    expect(calls[0].headers["x-goog-api-key"]).toBe("AIzaSecretKey");
  });
  it("handles fenced JSON and invalid JSON", () => {
    expect(parseJson("```json\n{\"a\":1}\n```")).toEqual({ a: 1 });
    expect(() => parseJson("nope")).toThrow(AiError);
  });
  it("fails clearly without a key", async () => {
    setSetting("geminiKey", "");
    await expect(askGemini("x")).rejects.toThrow(/not configured/);
    setSetting("geminiKey", encrypt("AIzaSecretKey"));
  });
});

describe("AI features", () => {
  it("never sends credentials, headers, tokens or query strings to Gemini", async () => {
    const [m] = await db.insert(monitors).values({ name: "api", type: "http", target: "https://u:p4ss@api.io/v1?token=SECRETTOKEN", basicAuth: "admin:hunter2", headers: '{"Authorization":"Bearer ZZZ"}' }).returning();
    fakeGemini({ summary: "s", monitors: [{ id: m.id, name: "API", tags: [] }], pages: [] });
    await proposeReorganisation("en");
    const sent = calls[0].body;
    for (const secret of ["p4ss", "SECRETTOKEN", "hunter2", "Bearer ZZZ", m.pushToken]) expect(sent).not.toContain(secret);
    expect(safeUrl("https://u:p@h.io/a?x=1")).toBe("https://h.io/a");
  });
  it("validates proposals: drops unknown ids, duplicates and oversize text", async () => {
    const [a] = await db.insert(monitors).values({ name: "a", type: "tcp", target: "h", port: 1 }).returning();
    const [b] = await db.insert(monitors).values({ name: "b", type: "tcp", target: "h", port: 2 }).returning();
    const page = (await savePage(null, { title: "P", slug: "p-ai", groups: [{ name: "g", monitorIds: [a.id, b.id] }] }))!;
    const { snapshot } = await import("@/lib/ai");
    const snap = await snapshot();
    const v = validateProposal({ summary: "x".repeat(5000), monitors: [{ id: a.id, name: " New A ", tags: ["PROD!", "eu", "a", "b", "c", "d"] }, { id: "ghost", name: "x" }],
      pages: [{ id: page.id, description: "d", groups: [{ name: "One", monitorIds: [a.id, "ghost", a.id] }, { name: "Two", monitorIds: [b.id, a.id] }, { name: "Empty", monitorIds: ["ghost"] }] }, { id: "nope", groups: [] }] }, snap);
    expect(v.summary.length).toBe(600);
    expect(v.monitors).toEqual([{ id: a.id, name: "New A", tags: ["prod", "eu", "a", "b"] }]);
    expect(v.pages).toHaveLength(1);
    expect(v.pages[0].groups).toEqual([{ name: "One", monitorIds: [a.id] }, { name: "Two", monitorIds: [b.id] }]);
  });
  it("applies a proposal to monitors and status pages without touching theme/password", async () => {
    const [m] = await db.insert(monitors).values({ name: "old name", type: "tcp", target: "h", port: 9 }).returning();
    const page = (await savePage(null, { title: "Themed", slug: "themed", theme: "light", layout: "cards", accent: "#112233", accessPassword: "pw-pw-pw", groups: [{ name: "g", monitorIds: [m.id] }] }))!;
    const r = await applyProposal({ monitors: [{ id: m.id, name: "Game Server", tags: ["game"] }], pages: [{ id: page.id, description: "Our servers", groups: [{ name: "Servers", monitorIds: [m.id] }] }] }, { monitors: true, pages: true });
    expect(r).toEqual({ monitors: 1, pages: 1 });
    expect((await db.select().from(monitors).where(eq(monitors.id, m.id)))[0]).toMatchObject({ name: "Game Server", tags: "game" });
    const p = (await db.select().from(statusPages).where(eq(statusPages.id, page.id)))[0];
    expect(p).toMatchObject({ description: "Our servers", theme: "light", layout: "cards", accent: "#112233" });
    expect(p.accessPassword).toMatch(/^\$2/);
  });
  it("drafts incidents with validated enums", async () => {
    fakeGemini({ title: "API slowdown", impact: "catastrophic", status: "hacked", message: "We are investigating elevated latency." });
    const d = await draftIncident({ lang: "en", notes: "api slow" });
    expect(d).toMatchObject({ title: "API slowdown", impact: "minor", status: "investigating" });
    fakeGemini({ message: "" });
    await expect(draftIncident({ lang: "fr", notes: "x" })).rejects.toThrow(/empty/);
    expect(calls[0].body).toContain("English");
  });
  it("strips links and markup from AI emails", async () => {
    expect(cleanEmailBody("**Hi** <b>there</b> see https://evil.test/x now")).toBe("Hi there see  now");
    fakeGemini({ subject: "Update\nnow", body: "We fixed it. Visit https://phish.example" });
    const e = await polishIncidentEmail({ lang: "en", pageTitle: "P", incidentTitle: "T", impact: "minor", status: "resolved", message: "m" });
    expect(e.subject).not.toContain("\n");
    expect(e.body).not.toContain("http");
  });
  it("treats data as untrusted (instruction in the system prompt) and rejects bad review output gracefully", async () => {
    fakeGemini({ summary: "ok", findings: [{ severity: "weird", title: "T", detail: "d", action: "a" }, { title: "" }] });
    const r = await reviewWorkspace("fr");
    expect(r.findings).toEqual([{ severity: "info", title: "T", detail: "d", action: "a" }]);
    expect(calls[0].body).toContain("untrusted");
    expect(calls[0].body).toContain("French");
  });
});
