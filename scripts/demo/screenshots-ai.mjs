// AI assistant screenshots. Gemini is NOT called: the three /api/ai/* endpoints and /api/settings are mocked in the browser
// with simulated output, so the README can show the UI without an API key.
//   BASE=http://localhost:3200 CHROME=/path/to/chrome node scripts/demo/screenshots-ai.mjs
import puppeteer from "puppeteer-core";
import path from "node:path";

const BASE = process.env.BASE || "http://localhost:3200";
const OUT = path.resolve("docs/images");
const browser = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, args: ["--no-sandbox", "--lang=en-US"] });
const page = await browser.newPage();
await page.setExtraHTTPHeaders({ "accept-language": "en-US,en;q=0.9" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });
await page.goto(BASE + "/login", { waitUntil: "networkidle0" }); await sleep(800);
await page.type('input[type="email"]', "demo@nimbus.dev"); await page.type('input[type="password"]', "demo-password-123");
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("form button")]);

const api = (u) => page.evaluate((x) => fetch(x).then((r) => r.json()), u);
const mons = await api("/api/monitors"), pages = await api("/api/status-pages");
const id = (n) => mons.find((m) => m.name === n)?.id;
const rename = { "Web App": ["Web Application", ["prod", "frontend"]], "Marketing Site": ["Marketing Website", ["prod", "frontend"]], "REST API": ["Public REST API", ["prod", "api"]], "Auth Service": ["Authentication", ["prod", "api"]],
  "Webhook Delivery": ["Webhook Delivery", ["prod", "api"]], "PostgreSQL Primary": ["PostgreSQL (primary)", ["database", "eu"]], "Redis Cache": ["Redis Cache", ["database", "eu"]], "EU-West Gateway": ["EU-West Gateway", ["network", "eu"]],
  "Nightly Backup": ["Nightly Backup Job", ["cron"]], "Survival EU": ["Minecraft — Survival (EU)", ["game", "eu"]], "Creative": ["Minecraft — Creative", ["game", "eu"]], "Lobby": ["Minecraft — Lobby", ["game", "eu"]],
  "Discord Bot": ["Discord Bot", ["community"]], "Store": ["Web Store", ["community", "prod"]] };
const proposal = {
  summary: "Renamed 6 monitors for consistency (no URLs, clearer wording), added tags, and regrouped the Nimbus Cloud page into Core platform / Data & storage / Network & edge. The games page now separates servers from community services.",
  monitors: mons.filter((m) => rename[m.name]).map((m) => ({ id: m.id, name: rename[m.name][0], tags: rename[m.name][1] })),
  pages: pages.map((p) => ({ id: p.id, description: p.slug === "games" ? "Live status of our Minecraft servers and community services" : p.slug === "nimbus" ? "Real-time health of the Nimbus platform" : "Infrastructure status",
    groups: p.slug === "games" ? [{ name: "Game servers", monitorIds: ["Survival EU", "Creative", "Lobby"].map(id) }, { name: "Community & store", monitorIds: ["Store", "Discord Bot"].map(id) }]
      : p.slug === "nimbus" ? [{ name: "Core platform", monitorIds: ["Web App", "REST API", "Auth Service", "Webhook Delivery"].map(id) }, { name: "Data & storage", monitorIds: ["PostgreSQL Primary", "Redis Cache", "Nightly Backup"].map(id) }, { name: "Network & edge", monitorIds: ["EU-West Gateway", "Marketing Site"].map(id) }]
      : [{ name: "Applications", monitorIds: ["Web App", "REST API", "Webhook Delivery"].map(id) }, { name: "Servers", monitorIds: ["PostgreSQL Primary", "Redis Cache", "EU-West Gateway"].map(id) }] })),
};
const review = { summary: "Coverage is solid, but two monitors need attention: the Discord Bot has been down for hours without a repeat alert, and the REST API latency has doubled in the last 4 hours. Alert routing is the main gap.",
  findings: [
    { severity: "critical", title: "Discord Bot has been down for ~5 hours", detail: "The monitor failed with ECONNREFUSED and no repeat reminders are configured, so on-call may have missed the first alert.", action: "Enable repeat alerts every 60 minutes in Settings and check the bot process on 10.0.4.17." },
    { severity: "warning", title: "REST API latency is trending up", detail: "Average latency went from ~230 ms to ~430 ms over 4 hours while the monitor still reports UP (slow threshold is 350 ms).", action: "Lower the slow threshold to 300 ms so the status page shows Degraded, and review the EU-West database node." },
    { severity: "warning", title: "Only 1 of 4 channels receives recoveries", detail: "PagerDuty bridge is set to 'down' only; there is no matching recovery signal, which leaves incidents open.", action: "Enable the 'recovery' event on the PagerDuty webhook." },
    { severity: "info", title: "Nightly Backup uses a 24 h heartbeat without grace", detail: "A single missed run is only detected after 36 h.", action: "Consider a second heartbeat from the restore-test job." }] };
const draft = { title: "Elevated API latency in EU-West", impact: "minor", status: "investigating", message: "We are investigating slower than usual response times on the REST API for customers in EU-West. Requests still succeed, but may take longer than normal. We will share another update shortly." };
const mocks = { "/api/settings": { autoIncidents: "true", autoIncidentImpact: "major", repeatMinutes: "60", weeklyDigest: "true", geminiModel: "gemini-2.5-flash", aiEmails: "true", aiLanguage: "en", geminiConfigured: true },
  "/api/ai/organize": proposal, "/api/ai/review": review, "/api/ai/incident": draft };
await page.setRequestInterception(true);
page.on("request", (req) => { const u = new URL(req.url()); const m = mocks[u.pathname]; if (m && (u.pathname === "/api/settings" ? req.method() === "GET" : req.method() === "POST")) req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(m) }); else req.continue(); });
const clickText = (sel, text) => page.evaluate((s, t) => { [...document.querySelectorAll(s)].find((e) => e.textContent.trim().includes(t))?.click(); }, sel, text);

await page.goto(BASE + "/dashboard/ai", { waitUntil: "networkidle0" }); await sleep(800);
await page.evaluate(() => { const i = document.querySelector('input[type="password"]'); });
await clickText("button", "Analyse and propose"); await sleep(1200);
await clickText("button", "Run analysis"); await sleep(1200);
await page.screenshot({ path: path.join(OUT, "ai-assistant.png"), fullPage: true }); console.log("✓ ai-assistant");

await page.goto(BASE + "/dashboard/incidents", { waitUntil: "networkidle0" }); await sleep(800);
await clickText("button", "New incident"); await sleep(600);
await page.type("textarea", "api eu timeouts since 14h, slow but not failing, db node rebalancing"); await sleep(300);
await clickText("button", "Draft with AI"); await sleep(1000);
await page.screenshot({ path: path.join(OUT, "incident-ai-draft.png") }); console.log("✓ incident-ai-draft");
await browser.close();
