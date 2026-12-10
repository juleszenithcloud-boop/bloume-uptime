# Contributing
1. `npm install`, then `npm run dev`.
2. Before opening a PR run `npx tsc --noEmit`, `npm test` and `npm run build`.
3. Keep the app single-process (no Redis / external workers) and DB access behind `src/db`.
