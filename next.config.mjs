import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.dirname(fileURLToPath(import.meta.url));
/** @type {import('next').NextConfig} */
export default {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3", "nodemailer", "pdfkit", "web-push", "pg"],
  // pdfkit reads its font metric files at runtime; make sure the standalone build ships them
  outputFileTracingIncludes: { "/api/reports/sla-pdf": ["./node_modules/pdfkit/js/data/**/*"], "/instrumentation": ["./node_modules/pdfkit/js/data/**/*"] },
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }] },
    { source: "/dashboard/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }, { key: "Cache-Control", value: "no-store" }] }];
  },
  webpack: (config) => {
    config.resolve.alias["@"] = path.join(root, "src");
    return config;
  },
};
