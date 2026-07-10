import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchRegistry } from "../../src/registry/fetchRegistry.js";
import fixture from "./fixtures/registry.sample.json" with { type: "json" };

describe("fetchRegistry", () => {
  let cachePath: string;

  beforeEach(async () => {
    cachePath = path.join(os.tmpdir(), `acp-ws-test-cache-${Date.now()}-${Math.random()}.json`);
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await fs.rm(cachePath, { force: true });
  });

  it("fetches and validates the registry, then caches it to disk", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => fixture
    });
    vi.stubGlobal("fetch", fetchMock);

    const registry = await fetchRegistry({ url: "https://example.com/registry.json", cachePath });
    expect(registry.agents).toHaveLength(4);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const cacheRaw = await fs.readFile(cachePath, "utf-8");
    expect(JSON.parse(cacheRaw).registry.agents).toHaveLength(4);
  });

  it("serves from cache within the TTL without refetching", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => fixture
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchRegistry({ url: "https://example.com/registry.json", cachePath, ttlMs: 60_000 });
    await fetchRegistry({ url: "https://example.com/registry.json", cachePath, ttlMs: 60_000 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws when the response is not ok", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 500, statusText: "Internal Server Error" })
    );

    await expect(
      fetchRegistry({ url: "https://example.com/registry.json", cachePath })
    ).rejects.toThrow(/500/);
  });
});
