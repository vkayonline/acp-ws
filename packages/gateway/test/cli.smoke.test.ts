import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliPath = path.join(__dirname, "..", "dist", "cli.js");

describe("acp-ws-gateway CLI (smoke)", () => {
  it("starts, prints its listening banner and warnings, and shuts down on SIGTERM", async () => {
    const child = spawn(process.execPath, [cliPath, "--port", "0", "--host", "127.0.0.1"], {
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stdout = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });

    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`CLI did not print its full startup output in time. stdout so far: ${stdout}`)), 5000);
        // Wait for the last of the three synchronous console.log lines: since stdout
        // writes can arrive as separate 'data' events, resolving on the first
        // (banner) line risks racing ahead of the warning lines still in flight.
        child.stdout.on("data", () => {
          if (stdout.includes("no Origin allowlist configured")) {
            clearTimeout(timer);
            resolve();
          }
        });
        child.on("error", reject);
      });

      expect(stdout).toMatch(/acp-ws-gateway listening on ws:\/\/127\.0\.0\.1:\d+/);
      expect(stdout).toContain("warning: no auth token configured");
      expect(stdout).toContain("warning: no Origin allowlist configured");
    } finally {
      child.kill();
      await new Promise((resolve) => child.on("exit", resolve));
    }
  });
});
