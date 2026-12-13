import { describe, expect, it } from "vitest";
import { downtimeMin, since, sortMonitors, toCsv } from "../src/lib/list-tools";

const row = (name: string, status: string, lastLatency: number | null, uptime24: number | null, paused = false) => ({ name, status, lastLatency, uptime24, paused });
const list = [row("b", "up", 10, 100), row("a", "down", null, 50), row("c", "up", 90, 99, true)];

describe("list tools", () => {
  it("sorts by name, status, latency and uptime", () => {
    const names = (k: "name" | "status" | "latency" | "uptime") => sortMonitors(list, k).map((m) => m.name).join("");
    expect([names("name"), names("status"), names("latency"), names("uptime")]).toEqual(["abc", "abc", "cba", "acb"]);
  });
  it("quotes CSV and neutralises formulas", () => {
    expect(toCsv([["=1+1", 'say "hi", ok', -5, null]])).toBe(`'=1+1,"say ""hi"", ok",-5,`);
  });
  it("formats durations and downtime", () => {
    expect([since(45_000), since(3_900_000), since(90_000_000)]).toEqual(["45s", "1h 5m", "1d 1h"]);
    expect(downtimeMin(99, 1)).toBe(14);
  });
});
