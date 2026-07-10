import { describe, expect, it, vi } from "vitest";

vi.mock("../src/registry/index.js", () => ({
  fetchRegistry: vi.fn(),
  checkRunnable: vi.fn()
}));

const { fetchRegistry, checkRunnable } = await import("../src/registry/index.js");
const { listAgents } = await import("../src/routes.js");

describe("listAgents", () => {
  it("projects each registry entry into an AgentListItem with its runnability", async () => {
    vi.mocked(fetchRegistry).mockResolvedValue({
      version: "1.0.0",
      agents: [
        {
          id: "a",
          name: "Agent A",
          version: "1.0.0",
          description: "does things",
          icon: "https://example.com/a.svg",
          distribution: { npx: { package: "a-mcp" } }
        },
        {
          id: "b",
          name: "Agent B",
          version: "2.0.0",
          distribution: { npx: { package: "b-mcp" } }
        }
      ]
    });
    vi.mocked(checkRunnable)
      .mockResolvedValueOnce({ runnable: true, method: "npx" })
      .mockResolvedValueOnce({ runnable: false, reason: "npx is not available on PATH" });

    const agents = await listAgents();

    expect(agents).toEqual([
      { id: "a", name: "Agent A", description: "does things", icon: "https://example.com/a.svg", version: "1.0.0", runnable: true, runnableReason: undefined },
      { id: "b", name: "Agent B", description: undefined, icon: undefined, version: "2.0.0", runnable: false, runnableReason: "npx is not available on PATH" }
    ]);
  });

  it("returns an empty list when the registry has no agents", async () => {
    vi.mocked(fetchRegistry).mockResolvedValue({ version: "1.0.0", agents: [] });
    const agents = await listAgents();
    expect(agents).toEqual([]);
  });
});
