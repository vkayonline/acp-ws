import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { GatewayConfig } from "../src/config.js";
import { createGatewayServer } from "../src/server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fakeAgentPath = path.join(__dirname, "fixtures", "fake-agent.mjs");

let server: ReturnType<typeof createGatewayServer> | undefined;

afterEach(async () => {
  if (server) {
    await new Promise((resolve) => server!.close(resolve));
    server = undefined;
  }
});

function testConfig(overrides: Partial<GatewayConfig> = {}): GatewayConfig {
  return {
    host: "127.0.0.1",
    port: 0,
    reconnectGraceMs: 200,
    ...overrides
  };
}

function startServer(config: Partial<GatewayConfig> = {}): Promise<number> {
  server = createGatewayServer({
    config: testConfig(config),
    resolveAgent: async () => ({ cmd: process.execPath, args: [fakeAgentPath], env: process.env as Record<string, string> }),
    listAgents: async () => [{ id: "fake", name: "Fake Agent", version: "0.0.1", runnable: true }]
  });
  return new Promise((resolve) => {
    server!.listen(0, "127.0.0.1", () => {
      resolve((server!.address() as AddressInfo).port);
    });
  });
}

interface Connection {
  ws: WebSocket;
  next(): Promise<any>;
}

/**
 * Attaches the message listener at socket-creation time, before awaiting
 * 'open'. The server can push a message (the session announce) the instant
 * the handshake completes; over loopback that can land in the same
 * synchronous pass as the 'open' event, so a listener added only after
 * `await open` can miss it. A real client must do the same.
 */
async function connect(port: number, opts: { session?: string; token?: string; origin?: string } = {}): Promise<Connection> {
  const params = new URLSearchParams();
  if (opts.session) params.set("session", opts.session);
  if (opts.token) params.set("token", opts.token);
  const qs = params.toString();
  const headers = opts.origin ? { Origin: opts.origin } : undefined;
  const ws = new WebSocket(`ws://127.0.0.1:${port}/agent/fake${qs ? `?${qs}` : ""}`, { headers });

  const queue: any[] = [];
  const waiters: Array<(msg: any) => void> = [];
  ws.on("message", (data) => {
    const msg = JSON.parse(data.toString());
    const waiter = waiters.shift();
    if (waiter) waiter(msg);
    else queue.push(msg);
  });

  await new Promise((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });

  return {
    ws,
    next(): Promise<any> {
      if (queue.length > 0) return Promise.resolve(queue.shift());
      return new Promise((resolve) => waiters.push(resolve));
    }
  };
}

describe("gateway server: agent list", () => {
  it("serves the agent list over GET /agents", async () => {
    const port = await startServer();
    const response = await fetch(`http://127.0.0.1:${port}/agents`);
    const body = await response.json();
    expect(body).toEqual([{ id: "fake", name: "Fake Agent", version: "0.0.1", runnable: true }]);
  });

  it("rejects GET /agents when a token is required but missing", async () => {
    const port = await startServer({ authToken: "s3cret" });
    const response = await fetch(`http://127.0.0.1:${port}/agents`);
    expect(response.status).toBe(401);
  });

  it("accepts GET /agents with a valid bearer token", async () => {
    const port = await startServer({ authToken: "s3cret" });
    const response = await fetch(`http://127.0.0.1:${port}/agents`, {
      headers: { Authorization: "Bearer s3cret" }
    });
    expect(response.status).toBe(200);
  });

  it("rejects GET /agents from a disallowed origin", async () => {
    const port = await startServer({ allowedOrigins: ["https://allowed.example"] });
    const response = await fetch(`http://127.0.0.1:${port}/agents`, {
      headers: { Origin: "https://evil.example" }
    });
    expect(response.status).toBe(403);
  });

  it("echoes an allowed Origin back in Access-Control-Allow-Origin", async () => {
    const port = await startServer({ allowedOrigins: ["https://allowed.example"] });
    const response = await fetch(`http://127.0.0.1:${port}/agents`, {
      headers: { Origin: "https://allowed.example" }
    });
    expect(response.headers.get("access-control-allow-origin")).toBe("https://allowed.example");
  });

  it("returns 500 with the error message when listAgents rejects", async () => {
    server = createGatewayServer({
      config: testConfig(),
      listAgents: async () => {
        throw new Error("registry unreachable");
      }
    });
    const port = await new Promise<number>((resolve) => {
      server!.listen(0, "127.0.0.1", () => resolve((server!.address() as AddressInfo).port));
    });

    const response = await fetch(`http://127.0.0.1:${port}/agents`);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "registry unreachable" });
  });

  it("responds to an OPTIONS preflight with 204 and CORS headers", async () => {
    const port = await startServer();
    const response = await fetch(`http://127.0.0.1:${port}/agents`, { method: "OPTIONS" });
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-methods")).toContain("GET");
  });

  it("returns 404 for an unknown route", async () => {
    const port = await startServer();
    const response = await fetch(`http://127.0.0.1:${port}/not-a-real-route`);
    expect(response.status).toBe(404);
  });
});

describe("gateway server: WS relay", () => {
  it("relays initialize/session.new/session.prompt through a real WS client", async () => {
    const port = await startServer();
    const { ws, next } = await connect(port);

    const announce = await next();
    expect(announce.method).toBe("acp-ws/session");
    expect(typeof announce.params.sessionId).toBe("string");

    ws.send(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }));
    const initReply = await next();
    expect(initReply).toMatchObject({ jsonrpc: "2.0", id: 1, result: { protocolVersion: 1 } });

    ws.send(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "session/new", params: {} }));
    const sessionReply = await next();
    expect(sessionReply).toEqual({ jsonrpc: "2.0", id: 2, result: { sessionId: "test-session" } });

    const updateNotification = await next();
    expect(updateNotification.method).toBe("session/update");

    ws.send(JSON.stringify({ jsonrpc: "2.0", id: 3, method: "session/prompt", params: {} }));
    const promptReply = await next();
    expect(promptReply).toEqual({ jsonrpc: "2.0", id: 3, result: { stopReason: "end_turn" } });

    ws.close();
  });

  it("rejects a WS connection from a disallowed origin", async () => {
    const port = await startServer({ allowedOrigins: ["https://allowed.example"] });
    await expect(connect(port, { origin: "https://evil.example" })).rejects.toBeDefined();
  });

  it("accepts a WS connection from an allowed origin", async () => {
    const port = await startServer({ allowedOrigins: ["https://allowed.example"] });
    const { ws, next } = await connect(port, { origin: "https://allowed.example" });
    const announce = await next();
    expect(announce.method).toBe("acp-ws/session");
    ws.close();
  });

  it("rejects a WS connection with an invalid token", async () => {
    const port = await startServer({ authToken: "s3cret" });
    await expect(connect(port, { token: "wrong" })).rejects.toBeDefined();
  });

  it("destroys the socket for an upgrade request whose path doesn't match /agent/:id", async () => {
    const port = await startServer();
    const ws = new WebSocket(`ws://127.0.0.1:${port}/not-an-agent-path`);
    await new Promise<void>((resolve) => {
      ws.once("error", () => resolve());
      ws.once("close", () => resolve());
    });
  });

  it("closes the WS with code 1011 when resolveAgent rejects", async () => {
    server = createGatewayServer({
      config: testConfig(),
      resolveAgent: async () => {
        throw new Error("Unknown agent id: fake");
      }
    });
    const port = await new Promise<number>((resolve) => {
      server!.listen(0, "127.0.0.1", () => resolve((server!.address() as AddressInfo).port));
    });

    const ws = new WebSocket(`ws://127.0.0.1:${port}/agent/fake`);
    const closeEvent = await new Promise<{ code: number; reason: Buffer }>((resolve) => {
      ws.once("close", (code, reason) => resolve({ code, reason }));
    });
    expect(closeEvent.code).toBe(1011);
    expect(closeEvent.reason.toString()).toContain("Unknown agent id");
  });

  it("resumes the same agent process when reconnecting within the grace period", async () => {
    const port = await startServer({ reconnectGraceMs: 2000 });
    const first = await connect(port);
    const announce = await first.next();
    const sessionId = announce.params.sessionId as string;

    first.ws.send(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }));
    const firstReply = await first.next();
    const firstPid = firstReply.result.pid;

    first.ws.close();
    await new Promise((resolve) => setTimeout(resolve, 20));

    const second = await connect(port, { session: sessionId });
    const announce2 = await second.next();
    expect(announce2.params.sessionId).toBe(sessionId);

    second.ws.send(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "initialize", params: {} }));
    const secondReply = await second.next();
    expect(secondReply.result.pid).toBe(firstPid);

    second.ws.close();
  });

  it("does not resume the agent once the grace period has expired", async () => {
    const port = await startServer({ reconnectGraceMs: 30 });
    const first = await connect(port);
    const announce = await first.next();
    const sessionId = announce.params.sessionId as string;

    first.ws.send(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }));
    const firstReply = await first.next();
    const firstPid = firstReply.result.pid;
    first.ws.close();

    await new Promise((resolve) => setTimeout(resolve, 100));

    const second = await connect(port, { session: sessionId });
    const announce2 = await second.next();
    expect(announce2.params.sessionId).toBe(sessionId);
    second.ws.send(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "initialize", params: {} }));
    const secondReply = await second.next();
    expect(secondReply.result.pid).not.toBe(firstPid);
    second.ws.close();
  });
});
