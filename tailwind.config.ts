import type { Config } from "tailwindcss";
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: { colors: {
    bg: "rgb(var(--bg) / <alpha-value>)", panel: "rgb(var(--panel) / <alpha-value>)", panel2: "rgb(var(--panel2) / <alpha-value>)",
    line: "rgb(var(--line) / <alpha-value>)", mute: "rgb(var(--mute) / <alpha-value>)", fg: "rgb(var(--fg) / <alpha-value>)",
    ok: "#3ecf8e", warn: "#f5a524", bad: "#f31260", accent: "rgb(var(--accent) / <alpha-value>)" } } },
  plugins: [],
} satisfies Config;
