import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { binaryPlatformKey, detectToolAvailability } from "./platform.js";
import { RegistryEntry, RunnableCheck, SpawnSpec } from "./types.js";

const execFileAsync = promisify(execFile);
const DEFAULT_CACHE_DIR = path.join(os.tmpdir(), "acp-ws-agent-cache");

export interface ResolveOptions {
  cacheDir?: string;
  env?: Record<string, string>;
}

export async function checkRunnable(entry: RegistryEntry): Promise<RunnableCheck> {
  const { npx, uvx, binary } = entry.distribution;

  if (npx) {
    const { npx: hasNpx } = await detectToolAvailability();
    return hasNpx
      ? { runnable: true, method: "npx" }
      : { runnable: false, reason: "npx is not available on PATH" };
  }
  if (uvx) {
    const { uvx: hasUvx } = await detectToolAvailability();
    return hasUvx
      ? { runnable: true, method: "uvx" }
      : { runnable: false, reason: "uvx is not available on PATH" };
  }
  if (binary) {
    const key = binaryPlatformKey();
    return binary[key]
      ? { runnable: true, method: "binary" }
      : { runnable: false, reason: `no binary distribution for platform ${key}` };
  }
  return { runnable: false, reason: "entry has no supported distribution method" };
}

export async function resolveSpawnSpec(entry: RegistryEntry, options: ResolveOptions = {}): Promise<SpawnSpec> {
  const { npx, uvx, binary } = entry.distribution;
  const baseEnv = { ...process.env, ...options.env } as Record<string, string>;

  if (npx) {
    return {
      cmd: "npx",
      args: ["-y", npx.package, ...(npx.args ?? [])],
      env: baseEnv
    };
  }
  if (uvx) {
    return {
      cmd: "uvx",
      args: [uvx.package, ...(uvx.args ?? [])],
      env: baseEnv
    };
  }
  if (binary) {
    const key = binaryPlatformKey();
    const target = binary[key];
    if (!target) {
      throw new Error(`No binary distribution for platform ${key} in agent ${entry.id}`);
    }
    const installDir = await ensureBinaryInstalled(entry, key, target.archive, options.cacheDir);
    return {
      cmd: path.resolve(installDir, target.cmd),
      args: target.args ?? [],
      env: { ...baseEnv, ...(target.env ?? {}) }
    };
  }
  throw new Error(`Agent ${entry.id} has no supported distribution method`);
}

async function ensureBinaryInstalled(
  entry: RegistryEntry,
  platformKey: string,
  archiveUrl: string,
  cacheDir = DEFAULT_CACHE_DIR
): Promise<string> {
  const installDir = path.join(cacheDir, entry.id, entry.version, platformKey);
  const marker = path.join(installDir, ".installed");

  if (await pathExists(marker)) return installDir;

  await fs.mkdir(installDir, { recursive: true });
  const archivePath = path.join(installDir, path.basename(new URL(archiveUrl).pathname));

  const response = await fetch(archiveUrl);
  if (!response.ok) {
    throw new Error(`Failed to download ${archiveUrl}: ${response.status} ${response.statusText}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  await fs.writeFile(archivePath, buffer);

  await extractArchive(archivePath, installDir);
  await fs.writeFile(marker, "");
  return installDir;
}

async function extractArchive(archivePath: string, destDir: string): Promise<void> {
  // `tar` on modern Windows (bsdtar), macOS, and Linux all handle .tar.gz/.tgz;
  // bsdtar additionally handles .zip, which covers the registry's current archive formats.
  // The archive is passed as a bare filename with cwd set to its directory, not as an
  // absolute path: GNU tar parses any `-f` value containing a colon before the first
  // slash as a "host:path" remote-archive spec, which misfires on a Windows drive
  // letter (e.g. "C:\...") and fails with a connection error instead of reading the
  // local file. `--force-local` would fix GNU tar but isn't supported by the minimal
  // bsdtar Windows ships as its built-in `tar.exe`, so avoiding the colon entirely is
  // the option that works across both.
  await execFileAsync("tar", ["-xf", path.basename(archivePath), "-C", destDir], {
    cwd: path.dirname(archivePath)
  });
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
