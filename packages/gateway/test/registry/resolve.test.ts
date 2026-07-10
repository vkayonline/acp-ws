import { beforeEach, describe, expect, it, vi } from "vitest";
import { RegistrySchema } from "../../src/registry/types.js";
import fixture from "./fixtures/registry.sample.json" with { type: "json" };

vi.mock("../../src/registry/platform.js", () => ({
  detectToolAvailability: vi.fn(),
  binaryPlatformKey: vi.fn()
}));

const { detectToolAvailability, binaryPlatformKey } = await import("../../src/registry/platform.js");
const { checkRunnable, resolveSpawnSpec } = await import("../../src/registry/resolve.js");

const registry = RegistrySchema.parse(fixture);
const byId = (id: string) => registry.agents.find((a) => a.id === id)!;

describe("checkRunnable", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports runnable for an npx entry when npx is on PATH", async () => {
    vi.mocked(detectToolAvailability).mockResolvedValue({ npx: true, uvx: false });
    const result = await checkRunnable(byId("agoragentic-acp"));
    expect(result).toEqual({ runnable: true, method: "npx" });
  });

  it("reports not runnable for an npx entry when npx is missing", async () => {
    vi.mocked(detectToolAvailability).mockResolvedValue({ npx: false, uvx: false });
    const result = await checkRunnable(byId("agoragentic-acp"));
    expect(result.runnable).toBe(false);
    expect(result.reason).toMatch(/npx/i);
  });

  it("reports runnable for a uvx entry when uvx is on PATH", async () => {
    vi.mocked(detectToolAvailability).mockResolvedValue({ npx: false, uvx: true });
    const result = await checkRunnable(byId("fast-agent"));
    expect(result).toEqual({ runnable: true, method: "uvx" });
  });

  it("reports runnable for a binary entry matching the host platform", async () => {
    vi.mocked(binaryPlatformKey).mockReturnValue("linux-x86_64");
    const result = await checkRunnable(byId("amp-acp"));
    expect(result).toEqual({ runnable: true, method: "binary" });
  });

  it("reports not runnable for a binary entry with no matching platform", async () => {
    vi.mocked(binaryPlatformKey).mockReturnValue("linux-x86_64");
    const result = await checkRunnable(byId("vtcode"));
    expect(result.runnable).toBe(false);
    expect(result.reason).toMatch(/linux-x86_64/);
  });
});

describe("resolveSpawnSpec", () => {
  it("builds an npx spawn spec with -y and forwards package args", async () => {
    const spec = await resolveSpawnSpec(byId("agoragentic-acp"));
    expect(spec.cmd).toBe("npx");
    expect(spec.args).toEqual(["-y", "agoragentic-mcp@1.3.0", "--acp"]);
  });

  it("builds a uvx spawn spec forwarding package args", async () => {
    const spec = await resolveSpawnSpec(byId("fast-agent"));
    expect(spec.cmd).toBe("uvx");
    expect(spec.args).toEqual(["fast-agent-acp==0.9.4", "-x"]);
  });

  it("throws for a binary entry with no matching platform", async () => {
    vi.mocked(binaryPlatformKey).mockReturnValue("linux-x86_64");
    await expect(resolveSpawnSpec(byId("vtcode"))).rejects.toThrow(/No binary distribution/);
  });
});
