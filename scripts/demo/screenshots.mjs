// Captures README screenshots from a demo instance (see seed-demo.mjs).
//   npm i --no-save puppeteer-core
//   BASE=http://localhost:3200 CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe" node scripts/demo/screenshots.mjs
import puppeteer from "puppeteer-core";
import path from "node:path";
import fs from "node:fs";

const BASE = process.env.BASE || "http://localhost:3200";
const OUT = path.resolve("docs/images");
fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, args: ["--no-sandbox", "--lang=en-US"] });
const page = await browser.newPage();
await page.setExtraHTTPHeaders({ "accept-language": "en-US,en;q=0.9" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name, opts = {}) => { await sleep(opts.wait ?? 900); await page.screenshot({ path: path.join(OUT, name + ".png"), fullPage: !!opts.full }); console.log("✓", name); };
const go = async (url, vp = { width: 1440, height: 900, deviceScaleFactor: 1.5 }) => { await page.setViewport(vp); await page.goto(BASE + url, { waitUntil: "networkidle0" }); };
const clickText = async (sel, text) => { await page.evaluate((s, t) => { [...document.querySelectorAll(s)].find((e) => e.textContent.trim().includes(t))?.click(); }, sel, text); };

// public status pages
await go("/status/nimbus"); await shot("status-light-cards", { full: true });
await go("/status/orbit"); await shot("status-dark-classic", { full: true });
await go("/status/games"); await shot("status-midnight-compact", { full: true });
await go("/status/nimbus", { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true }); await shot("status-mobile", { full: false });

// dashboard
await go("/login");
await sleep(800); await page.type('input[type="email"]', "demo@nimbus.dev");
await page.type('input[type="password"]', "demo-password-123");
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("form button")]);
await go("/dashboard"); await shot("dashboard-overview", { full: true });
await go("/dashboard/monitors"); await shot("dashboard-monitors");
const link = await page.evaluate(() => [...document.querySelectorAll("a")].find((a) => a.textContent.includes("REST API"))?.href);
await go(new URL(link).pathname); await page.evaluate(() => window.scrollTo(0, 0)); await shot("monitor-detail", { full: true, wait: 1500 });
await go("/dashboard/monitors"); await clickText("button", "New monitor"); await shot("new-monitor-presets");
await go("/dashboard/status-pages"); await clickText("button", "New page"); await shot("status-page-templates");
await go("/dashboard/incidents"); await shot("dashboard-incidents", { full: true });
await go("/dashboard/notifications"); await shot("dashboard-notifications", { full: true });
await go("/dashboard/security"); await shot("dashboard-security", { full: true });
await go("/dashboard"); await page.keyboard.down("Control"); await page.keyboard.press("k"); await page.keyboard.up("Control"); await page.keyboard.type("min"); await shot("command-palette");
await page.setExtraHTTPHeaders({ "accept-language": "fr-FR,fr;q=0.9" });
await go("/dashboard"); await shot("dashboard-fr");
await browser.close();
