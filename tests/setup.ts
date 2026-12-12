import { initApp } from "@/lib/boot";
// Every test file gets a ready database (SQLite :memory: by default; DATABASE_URL=pglite://memory runs the suite on PostgreSQL).
await initApp();
