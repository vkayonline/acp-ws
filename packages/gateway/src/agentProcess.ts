import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import spawn from "cross-spawn";
import type { SpawnSpec } from "./registry/index.js";

export interface AgentProcess {
  send(line: string): void;
  onMessage(cb: (line: string) => void): void;
  onStderr(cb: (chunk: string) => void): void;
  onExit(cb: (code: number | null) => void): void;
  kill(): void;
  readonly exited: boolean;
}

export function spawnAgent(spec: SpawnSpec): AgentProcess {
  // cross-spawn resolves .cmd/.bat shims on Windows (spec.cmd is frequently
  // "npx", which is npx.cmd on PATH) without Node's built-in shell:true,
  // which breaks whenever the resolved command path contains a space (e.g.
  // "C:\Program Files\nodejs\node.exe" is split on the first space) and
  // passes spec.args through a real shell unescaped.
  const child = spawn(spec.cmd, spec.args, {
    env: spec.env,
    stdio: ["pipe", "pipe", "pipe"]
  }) as ChildProcessWithoutNullStreams;

  const messageHandlers: Array<(line: string) => void> = [];
  const stderrHandlers: Array<(chunk: string) => void> = [];
  const exitHandlers: Array<(code: number | null) => void> = [];
  let exited = false;

  const rl = createInterface({ input: child.stdout });
  rl.on("line", (line) => {
    for (const handler of messageHandlers) handler(line);
  });

  child.stderr.on("data", (chunk: Buffer) => {
    for (const handler of stderrHandlers) handler(chunk.toString("utf-8"));
  });

  child.on("exit", (code) => {
    exited = true;
    for (const handler of exitHandlers) handler(code);
  });

  // Without this handler, a spawn failure (bad path, missing binary, ENOENT)
  // throws an unhandled 'error' event that crashes the entire gateway
  // process — killing every other connected session, not just this one.
  child.on("error", (err) => {
    exited = true;
    for (const handler of stderrHandlers) handler(`[spawn error] ${err.message}\n`);
    for (const handler of exitHandlers) handler(null);
  });

  return {
    send(line: string) {
      if (!exited) child.stdin.write(line + "\n");
    },
    onMessage(cb) {
      messageHandlers.push(cb);
    },
    onStderr(cb) {
      stderrHandlers.push(cb);
    },
    onExit(cb) {
      exitHandlers.push(cb);
    },
    kill() {
      if (!exited) child.kill();
    },
    get exited() {
      return exited;
    }
  };
}
