import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export function binaryPlatformKey(): string {
  const arch = process.arch === "arm64" ? "aarch64" : "x86_64";
  const os = process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "windows" : "linux";
  return `${os}-${arch}`;
}

async function commandExists(cmd: string): Promise<boolean> {
  try {
    await execFileAsync(process.platform === "win32" ? "where" : "which", [cmd]);
    return true;
  } catch {
    return false;
  }
}

export interface ToolAvailability {
  npx: boolean;
  uvx: boolean;
}

let cached: ToolAvailability | undefined;

export async function detectToolAvailability(): Promise<ToolAvailability> {
  if (cached) return cached;
  const [npx, uvx] = await Promise.all([commandExists("npx"), commandExists("uvx")]);
  cached = { npx, uvx };
  return cached;
}
