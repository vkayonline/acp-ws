import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Registry, RegistrySchema } from "./types.js";

const DEFAULT_REGISTRY_URL = "https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json";
const DEFAULT_TTL_MS = 60 * 60 * 1000; // 1 hour, matches the registry's own hourly update cadence
const DEFAULT_CACHE_PATH = path.join(os.tmpdir(), "acp-ws-registry-cache.json");

export interface FetchRegistryOptions {
  url?: string;
  cachePath?: string;
  ttlMs?: number;
  forceRefresh?: boolean;
}

interface CacheFile {
  fetchedAt: number;
  registry: Registry;
}

export async function fetchRegistry(options: FetchRegistryOptions = {}): Promise<Registry> {
  const url = options.url ?? DEFAULT_REGISTRY_URL;
  const cachePath = options.cachePath ?? DEFAULT_CACHE_PATH;
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;

  if (!options.forceRefresh) {
    const cached = await readCache(cachePath, ttlMs);
    if (cached) return cached;
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ACP registry: ${response.status} ${response.statusText}`);
  }
  const json = await response.json();
  const registry = RegistrySchema.parse(json);

  await writeCache(cachePath, registry);
  return registry;
}

async function readCache(cachePath: string, ttlMs: number): Promise<Registry | undefined> {
  try {
    const raw = await fs.readFile(cachePath, "utf-8");
    const cache = JSON.parse(raw) as CacheFile;
    if (Date.now() - cache.fetchedAt > ttlMs) return undefined;
    return RegistrySchema.parse(cache.registry);
  } catch {
    return undefined;
  }
}

async function writeCache(cachePath: string, registry: Registry): Promise<void> {
  const cache: CacheFile = { fetchedAt: Date.now(), registry };
  await fs.writeFile(cachePath, JSON.stringify(cache), "utf-8");
}
