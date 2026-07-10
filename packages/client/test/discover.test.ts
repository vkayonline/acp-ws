import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverAgents } from "../src/discover.js";

describe("discoverAgents", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches /agents relative to the gateway URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => [{ id: "fake", name: "Fake", version: "1.0.0", runnable: true }]
    });
    vi.stubGlobal("fetch", fetchMock);

    const agents = await discoverAgents("http://localhost:8787");
    expect(agents).toEqual([{ id: "fake", name: "Fake", version: "1.0.0", runnable: true }]);

    const [url] = fetchMock.mock.calls[0];
    expect(url.toString()).toBe("http://localhost:8787/agents");
  });

  it("sends a bearer token header when provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, statusText: "OK", json: async () => [] });
    vi.stubGlobal("fetch", fetchMock);

    await discoverAgents("http://localhost:8787", { token: "s3cret" });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers.Authorization).toBe("Bearer s3cret");
  });

  it("throws when the response is not ok", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, statusText: "Internal Server Error" }));
    await expect(discoverAgents("http://localhost:8787")).rejects.toThrow(/500/);
  });
});
