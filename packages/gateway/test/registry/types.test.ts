import { describe, expect, it } from "vitest";
import { RegistrySchema } from "../../src/registry/types.js";
import fixture from "./fixtures/registry.sample.json" with { type: "json" };

describe("RegistrySchema", () => {
  it("parses a real-shaped registry snapshot", () => {
    const registry = RegistrySchema.parse(fixture);
    expect(registry.agents).toHaveLength(4);
    expect(registry.agents.map((a) => a.id)).toEqual([
      "agoragentic-acp",
      "fast-agent",
      "amp-acp",
      "vtcode"
    ]);
  });

  it("rejects an entry with no distribution field", () => {
    const bad = { version: "1.0.0", agents: [{ id: "x", name: "X", version: "1.0.0" }] };
    expect(() => RegistrySchema.parse(bad)).toThrow();
  });
});
