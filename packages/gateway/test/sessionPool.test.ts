import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import type { AgentProcess } from "../src/agentProcess.js";
import { SessionPool } from "../src/sessionPool.js";

class FakeWebSocket extends EventEmitter {
  readyState = 1;
  sent: string[] = [];
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.emit("close");
  }
}

function fakeAgent(): AgentProcess & { emitExit(): void } {
  const exitHandlers: Array<(code: number | null) => void> = [];
  let exited = false;
  return {
    send: vi.fn(),
    onMessage: () => {},
    onStderr: () => {},
    onExit: (cb) => exitHandlers.push(cb),
    kill: vi.fn(),
    get exited() {
      return exited;
    },
    emitExit() {
      exited = true;
      for (const h of exitHandlers) h(0);
    }
  };
}

describe("SessionPool", () => {
  it("announces a fresh session id and tracks it in size", () => {
    const pool = new SessionPool(1000);
    const ws = new FakeWebSocket() as any;
    const createAgent = vi.fn(() => fakeAgent());

    const id = pool.attach(ws, undefined, createAgent);

    expect(typeof id).toBe("string");
    expect(createAgent).toHaveBeenCalledTimes(1);
    expect(pool.size).toBe(1);
    expect(JSON.parse(ws.sent[0])).toEqual({
      jsonrpc: "2.0",
      method: "acp-ws/session",
      params: { sessionId: id }
    });
  });

  it("reuses the same agent when the same session id is attached again before the grace period", () => {
    const pool = new SessionPool(1000);
    const createAgent = vi.fn(() => fakeAgent());

    const wsA = new FakeWebSocket() as any;
    const id = pool.attach(wsA, undefined, createAgent);
    wsA.close();

    const wsB = new FakeWebSocket() as any;
    pool.attach(wsB, id, createAgent);

    expect(createAgent).toHaveBeenCalledTimes(1);
    expect(pool.size).toBe(1);
  });

  it("kills the agent immediately on close when the grace period is zero", () => {
    const pool = new SessionPool(0);
    const ws = new FakeWebSocket() as any;
    const agent = fakeAgent();

    pool.attach(ws, undefined, () => agent);
    ws.close();

    expect(agent.kill).toHaveBeenCalledTimes(1);
    expect(pool.size).toBe(0);
  });

  it("drops the session from the pool when the agent exits on its own", () => {
    const pool = new SessionPool(1000);
    const ws = new FakeWebSocket() as any;
    const agent = fakeAgent();

    pool.attach(ws, undefined, () => agent);
    expect(pool.size).toBe(1);

    agent.emitExit();
    expect(pool.size).toBe(0);
  });

  it("kills the agent after the grace period elapses without a reconnect", async () => {
    vi.useFakeTimers();
    try {
      const pool = new SessionPool(50);
      const ws = new FakeWebSocket() as any;
      const agent = fakeAgent();

      pool.attach(ws, undefined, () => agent);
      ws.close();

      expect(agent.kill).not.toHaveBeenCalled();
      vi.advanceTimersByTime(60);
      expect(agent.kill).toHaveBeenCalledTimes(1);
      expect(pool.size).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
