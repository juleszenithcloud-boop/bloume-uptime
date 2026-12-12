import { initDb, isPg } from "@/db";
import { loadSettings } from "./settings";
/** Create the schema (PostgreSQL) and load the settings cache. Call once at start-up (instrumentation) and in tests. */
export async function initApp() {
  if (isPg && !process.env.APP_SECRET) console.warn("[bloume-uptime] APP_SECRET is not set: with several instances it MUST be set to the same value on each, or stored keys cannot be decrypted.");
  await initDb();
  await loadSettings();
}
