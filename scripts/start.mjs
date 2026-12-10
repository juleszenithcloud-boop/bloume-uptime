import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "..");
const port = process.env.PORT || process.env.SERVER_PORT || "3000";
process.env.PORT = port;
process.env.HOSTNAME = process.env.HOSTNAME || "0.0.0.0";
const standalone = path.join(root, "server.js");
if (fs.existsSync(standalone)) {
  await import(pathToFileURL(standalone).href);
} else {
  const bin = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const p = spawn(process.execPath, [bin, "start", "-p", port, "-H", process.env.HOSTNAME], { stdio: "inherit", cwd: root });
  p.on("exit", (c) => process.exit(c ?? 0));
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => p.kill(s));
}
