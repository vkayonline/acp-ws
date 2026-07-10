import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { binaryPlatformKey } from "../../src/registry/platform.js";
import { resolveSpawnSpec } from "../../src/registry/resolve.js";
import type { RegistryEntry } from "../../src/registry/types.js";

// Real fixture archive (not mocked): exercises the actual download -> write
// -> `tar -xf` extraction -> install-marker caching path, using the same
// system `tar` binary resolveSpawnSpec shells out to in production.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureArchivePath = path.join(__dirname, "fixtures", "amp-acp-fixture.tar.gz");

function binaryEntry(cacheKeySuffix: string): RegistryEntry {
  const platformKey = binaryPlatformKey();
  return {
    id: `amp-acp-test-${cacheKeySuffix}`,
    name: "Amp (test)",
    version: "0.8.1",
    distribution: {
      binary: {
        [platformKey]: {
          archive: `https://example.com/amp-acp-${platformKey}.tar.gz`,
          cmd: "amp-acp-stub.txt"
        }
      }
    }
  };
}

describe("resolveSpawnSpec: binary distribution", () => {
  let cacheDir: string;

  afterEach(async () => {
    vi.unstubAllGlobals();
    if (cacheDir) await fs.rm(cacheDir, { recursive: true, force: true });
  });

  it("downloads, extracts, and returns a spawn spec pointing at the extracted binary", async () => {
    cacheDir = path.join(os.tmpdir(), `acp-ws-test-agent-cache-${Date.now()}-${Math.random()}`);
    const archiveBytes = await fs.readFile(fixtureArchivePath);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      arrayBuffer: async () => archiveBytes.buffer.slice(archiveBytes.byteOffset, archiveBytes.byteOffset + archiveBytes.byteLength)
    });
    vi.stubGlobal("fetch", fetchMock);

    const entry = binaryEntry("download");
    const spec = await resolveSpawnSpec(entry, { cacheDir });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(spec.cmd).toBe(path.resolve(cacheDir, entry.id, entry.version, binaryPlatformKey(), "amp-acp-stub.txt"));
    await expect(fs.access(spec.cmd)).resolves.toBeUndefined();
  });

  it("reuses the extracted install on a second call instead of re-downloading", async () => {
    cacheDir = path.join(os.tmpdir(), `acp-ws-test-agent-cache-${Date.now()}-${Math.random()}`);
    const archiveBytes = await fs.readFile(fixtureArchivePath);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      arrayBuffer: async () => archiveBytes.buffer.slice(archiveBytes.byteOffset, archiveBytes.byteOffset + archiveBytes.byteLength)
    });
    vi.stubGlobal("fetch", fetchMock);

    const entry = binaryEntry("cache-reuse");
    await resolveSpawnSpec(entry, { cacheDir });
    await resolveSpawnSpec(entry, { cacheDir });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws when the archive download fails", async () => {
    cacheDir = path.join(os.tmpdir(), `acp-ws-test-agent-cache-${Date.now()}-${Math.random()}`);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404, statusText: "Not Found" }));

    const entry = binaryEntry("download-failure");
    await expect(resolveSpawnSpec(entry, { cacheDir })).rejects.toThrow(/404/);
  });
});
