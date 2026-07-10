import { describe, expect, it } from "vitest";
import { extractToken, isOriginAllowed, isTokenValid } from "../src/auth.js";

describe("isOriginAllowed", () => {
  it("allows anything when no allowlist is configured", () => {
    expect(isOriginAllowed(undefined, undefined)).toBe(true);
    expect(isOriginAllowed("https://anything.example", undefined)).toBe(true);
  });

  it("rejects a missing Origin when an allowlist is configured", () => {
    expect(isOriginAllowed(undefined, ["https://ok.example"])).toBe(false);
  });

  it("rejects an origin not on the allowlist", () => {
    expect(isOriginAllowed("https://evil.example", ["https://ok.example"])).toBe(false);
  });

  it("accepts an origin on the allowlist", () => {
    expect(isOriginAllowed("https://ok.example", ["https://ok.example"])).toBe(true);
  });
});

describe("extractToken", () => {
  it("prefers the Authorization bearer header", () => {
    expect(extractToken("Bearer abc", "def")).toBe("abc");
  });

  it("falls back to the query token when no header is present", () => {
    expect(extractToken(undefined, "def")).toBe("def");
  });

  it("ignores a malformed Authorization header", () => {
    expect(extractToken("Basic abc", "def")).toBe("def");
  });
});

describe("isTokenValid", () => {
  it("accepts anything when no token is configured", () => {
    expect(isTokenValid(undefined, undefined)).toBe(true);
    expect(isTokenValid("whatever", undefined)).toBe(true);
  });

  it("rejects a missing token when one is required", () => {
    expect(isTokenValid(undefined, "secret")).toBe(false);
  });

  it("rejects a wrong token", () => {
    expect(isTokenValid("wrong", "secret")).toBe(false);
  });

  it("accepts the correct token", () => {
    expect(isTokenValid("secret", "secret")).toBe(true);
  });
});
