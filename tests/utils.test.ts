import { describe, it, expect } from "vitest";
import { matchStatus, pct, fillDays, dayLevel, slugify, generateApiKey, sha256, hmacSign, parseHeaders } from "@/lib/utils";

describe("utils", () => {
  it("matchStatus", () => {
    expect(matchStatus(200, "200-299")).toBe(true);
    expect(matchStatus(301, "200-299")).toBe(false);
    expect(matchStatus(301, "200,301")).toBe(true);
    expect(matchStatus(404, "400-404, 500")).toBe(true);
    expect(matchStatus(204, "")).toBe(true);
  });
  it("pct & dayLevel", () => {
    expect(pct(99, 100)).toBe(99);
    expect(pct(0, 0)).toBeNull();
    expect(dayLevel({ total: 100, up: 100 })).toBe("up");
    expect(dayLevel({ total: 100, up: 97 })).toBe("degraded");
    expect(dayLevel({ total: 100, up: 50 })).toBe("down");
    expect(dayLevel()).toBe("none");
  });
  it("fillDays gives contiguous days", () => {
    const d = fillDays([], 90);
    expect(d).toHaveLength(90);
    expect(d.every((x) => x.level === "none")).toBe(true);
  });
  it("slugify", () => expect(slugify("Mon Service Été!")).toBe("mon-service-ete"));
  it("api keys are prefixed and hashed", () => {
    const k = generateApiKey();
    expect(k.raw.startsWith("bu_live_")).toBe(true);
    expect(k.hash).toBe(sha256(k.raw));
  });
  it("hmac is deterministic", () => expect(hmacSign("s", "b")).toBe(hmacSign("s", "b")));
  it("parseHeaders", () => {
    expect(parseHeaders('{"a":1}')).toEqual({ a: "1" });
    expect(parseHeaders("nope")).toEqual({});
  });
});
