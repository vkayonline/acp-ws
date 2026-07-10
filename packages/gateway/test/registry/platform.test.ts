import { describe, expect, it } from "vitest";
import { binaryPlatformKey, detectToolAvailability } from "../../src/registry/platform.js";

describe("binaryPlatformKey", () => {
  it("returns a '<os>-<arch>' key matching the current host", () => {
    const expectedOs = process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "windows" : "linux";
    const expectedArch = process.arch === "arm64" ? "aarch64" : "x86_64";
    expect(binaryPlatformKey()).toBe(`${expectedOs}-${expectedArch}`);
  });

  it("only ever returns a known os and arch segment", () => {
    const [os, arch] = binaryPlatformKey().split("-");
    expect(["darwin", "windows", "linux"]).toContain(os);
    expect(["aarch64", "x86_64"]).toContain(arch);
  });
});

describe("detectToolAvailability", () => {
  it("reports npx/uvx as booleans and caches the result across calls", async () => {
    const first = await detectToolAvailability();
    expect(typeof first.npx).toBe("boolean");
    expect(typeof first.uvx).toBe("boolean");

    const second = await detectToolAvailability();
    expect(second).toBe(first);
  });
});
