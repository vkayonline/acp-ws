import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { spawnAgent } from "../src/agentProcess.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fakeAgentPath = path.join(__dirname, "fixtures", "fake-agent.mjs");

function waitForMessage(agent: ReturnType<typeof spawnAgent>): Promise<any> {
  return new Promise((resolve) => {
    agent.onMessage((line) => resolve(JSON.parse(line)));
  });
}

describe("spawnAgent", () => {
  it("relays a request/response round trip over stdio", async () => {
    const agent = spawnAgent({ cmd: process.execPath, args: [fakeAgentPath], env: process.env as Record<string, string> });
    const responsePromise = waitForMessage(agent);
    agent.send(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }));

    const response = await responsePromise;
    expect(response.jsonrpc).toBe("2.0");
    expect(response.id).toBe(1);
    expect(response.result).toMatchObject({ protocolVersion: 1, agentCapabilities: {} });
    expect(typeof response.result.pid).toBe("number");

    agent.kill();
  });

  it("fires onExit after kill", async () => {
    const agent = spawnAgent({ cmd: process.execPath, args: [fakeAgentPath], env: process.env as Record<string, string> });
    const exitPromise = new Promise<number | null>((resolve) => agent.onExit(resolve));

    agent.kill();

    await exitPromise;
    expect(agent.exited).toBe(true);
  });

  it("reports a spawn failure via onStderr/onExit instead of throwing or hanging", async () => {
    // Whether a nonexistent command surfaces as a Node-level 'error' event
    // (exitCode null) or as a shell reporting "not found" on stderr with a
    // nonzero exit code depends on the OS and how cross-spawn resolves the
    // command there — both are acceptable as long as spawnAgent never throws
    // and always eventually reports failure instead of hanging silently.
    const missingCmd = path.join(os.tmpdir(), "acp-ws-test-does-not-exist", "nope.exe");
    const agent = spawnAgent({ cmd: missingCmd, args: [], env: process.env as Record<string, string> });

    const stderrPromise = new Promise<string>((resolve) => agent.onStderr(resolve));
    const exitPromise = new Promise<number | null>((resolve) => agent.onExit(resolve));

    const [stderrChunk, exitCode] = await Promise.all([stderrPromise, exitPromise]);
    expect(stderrChunk.length).toBeGreaterThan(0);
    expect(exitCode === null || exitCode !== 0).toBe(true);
    expect(agent.exited).toBe(true);
  });

  it("send() is a no-op after the process has exited", async () => {
    const agent = spawnAgent({ cmd: process.execPath, args: [fakeAgentPath], env: process.env as Record<string, string> });
    agent.kill();
    await new Promise<void>((resolve) => agent.onExit(() => resolve()));

    expect(() => agent.send(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }))).not.toThrow();
  });
});
