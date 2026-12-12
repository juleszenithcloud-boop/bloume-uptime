export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initApp } = await import("./lib/boot");
    await initApp(); // schema (PostgreSQL) + settings cache, before any request is served
    const { isPg } = await import("./db");
    if (isPg) {
      const { loadSettings } = await import("./lib/settings");
      // other instances may change settings: refresh the in-memory cache regularly
      setInterval(() => { loadSettings().catch(() => undefined); }, 5000).unref?.();
    }
    const { startEngine, stopEngine } = await import("./lib/monitor-engine");
    startEngine();
    for (const sig of ["SIGTERM", "SIGINT"] as const) process.once(sig, () => { stopEngine().finally(() => process.exit(0)); });
  }
}
