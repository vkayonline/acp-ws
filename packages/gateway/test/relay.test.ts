import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import type { AgentProcess } from "../src/agentProcess.js";
import { attachRelay } from "../src/relay.js";

class FakeWebSocket extends EventEmitter {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;

  readyState = 1;
  sent: string[] = [];
  closed = false;
  terminated = false;
  pings = 0;

  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
    this.readyState = 3;
    this.emit("close");
  }
  terminate() {
    this.terminated = true;
  }
  ping() {
    this.pings++;
  }
}

function fakeAgent(): AgentProcess & { emitMessage(line: string): void; emitExit(): void; emitStderr(chunk: string): void } {
  const messageHandlers: Array<(line: string) => void> = [];
  const exitHandlers: Array<(code: number | null) => void> = [];
  const stderrHandlers: Array<(chunk: string) => void> = [];
  let exited = false;
  return {
    send: vi.fn(),
    onMessage: (cb) => messageHandlers.push(cb),
    onStderr: (cb) => stderrHandlers.push(cb),
    onExit: (cb) => exitHandlers.push(cb),
    kill: vi.fn(),
    get exited() {
      return exited;
    },
    emitMessage(line: string) {
      for (const h of messageHandlers) h(line);
    },
    emitExit() {
      exited = true;
      for (const h of exitHandlers) h(0);
    },
    emitStderr(chunk: string) {
      for (const h of stderrHandlers) h(chunk);
    }
  };
}

describe("attachRelay", () => {
  it("forwards WS messages to the agent", () => {
    const ws = new FakeWebSocket() as any;
    const agent = fakeAgent();
    attachRelay(ws, agent, { heartbeatIntervalMs: 1e9 });

    ws.emit("message", Buffer.from('{"jsonrpc":"2.0","id":1,"method":"initialize"}'));

    expect(agent.send).toHaveBeenCalledWith('{"jsonrpc":"2.0","id":1,"method":"initialize"}');
  });

  it("forwards agent messages to the WS", () => {
    const ws = new FakeWebSocket() as any;
    const agent = fakeAgent();
    attachRelay(ws, agent, { heartbeatIntervalMs: 1e9 });

    agent.emitMessage('{"jsonrpc":"2.0","id":1,"result":{}}');

    expect(ws.sent).toEqual(['{"jsonrpc":"2.0","id":1,"result":{}}']);
  });

  it("closes the WS when the agent exits", () => {
    const ws = new FakeWebSocket() as any;
    const agent = fakeAgent();
    attachRelay(ws, agent, { heartbeatIntervalMs: 1e9 });

    agent.emitExit();

    expect(ws.closed).toBe(true);
  });

  it("invokes onClose when the WS closes, without killing the agent itself", () => {
    const ws = new FakeWebSocket() as any;
    const agent = fakeAgent();
    const onClose = vi.fn();
    attachRelay(ws, agent, { heartbeatIntervalMs: 1e9, onClose });

    ws.emit("close");

    expect(onClose).toHaveBeenCalled();
    expect(agent.kill).not.toHaveBeenCalled();
  });

  it("forwards agent stderr to onStderr", () => {
    const ws = new FakeWebSocket() as any;
    const agent = fakeAgent();
    const onStderr = vi.fn();
    attachRelay(ws, agent, { heartbeatIntervalMs: 1e9, onStderr });

    agent.emitStderr("boom\n");

    expect(onStderr).toHaveBeenCalledWith("boom\n");
  });

  it("pings on each heartbeat tick and terminates a connection that never pongs", () => {
    vi.useFakeTimers();
    try {
      const ws = new FakeWebSocket() as any;
      const agent = fakeAgent();
      attachRelay(ws, agent, { heartbeatIntervalMs: 1000 });

      vi.advanceTimersByTime(1000);
      expect(ws.pings).toBe(1);
      expect(ws.terminated).toBe(false);

      // No pong arrives before the next tick -> connection is presumed dead.
      vi.advanceTimersByTime(1000);
      expect(ws.terminated).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stays alive across heartbeats as long as a pong arrives each interval", () => {
    vi.useFakeTimers();
    try {
      const ws = new FakeWebSocket() as any;
      const agent = fakeAgent();
      attachRelay(ws, agent, { heartbeatIntervalMs: 1000 });

      vi.advanceTimersByTime(1000);
      expect(ws.pings).toBe(1);
      ws.emit("pong");

      vi.advanceTimersByTime(1000);
      expect(ws.terminated).toBe(false);
      expect(ws.pings).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
