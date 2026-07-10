import { createGatewayServer } from "@vkayonline/acp-ws-gateway";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { connect } from "../src/connect.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fakeAgentPath = path.join(__dirname, "fixtures", "fake-agent.mjs");

let server: ReturnType<typeof createGatewayServer> | undefined;

afterEach(async () => {
  if (server) {
    await new Promise((resolve) => server!.close(resolve));
    server = undefined;
  }
});

function startServer(reconnectGraceMs = 200): Promise<string> {
  server = createGatewayServer({
    config: { host: "127.0.0.1", port: 0, reconnectGraceMs },
    resolveAgent: async () => ({ cmd: process.execPath, args: [fakeAgentPath], env: process.env as Record<string, string> })
  });
  return new Promise((resolve) => {
    server!.listen(0, "127.0.0.1", () => {
      resolve(`http://127.0.0.1:${(server!.address() as AddressInfo).port}`);
    });
  });
}

function waitFor<T>(fn: (resolve: (value: T) => void) => void): Promise<T> {
  return new Promise(fn);
}

describe("connect", () => {
  it("captures the session id from the announce message without forwarding it as a message", async () => {
    const gatewayUrl = await startServer();
    const receivedMessages: unknown[] = [];
    let conn!: ReturnType<typeof connect>;
    const sessionIdPromise = waitFor<string>((resolve) => {
      conn = connect(gatewayUrl, "fake", { onSessionId: resolve });
      conn.onMessage((m) => receivedMessages.push(m));
    });

    const sessionId = await sessionIdPromise;
    expect(typeof sessionId).toBe("string");
    expect(receivedMessages).toEqual([]);

    conn.close();
  });

  it("relays a request/response round trip to the agent", async () => {
    const gatewayUrl = await startServer();
    const conn = connect(gatewayUrl, "fake");

    const replyPromise = waitFor<any>((resolve) => {
      conn.onMessage((m: any) => {
        if (m.id === 1) resolve(m);
      });
    });
    conn.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });

    const reply = await replyPromise;
    expect(reply).toEqual({ jsonrpc: "2.0", id: 1, result: { protocolVersion: 1, agentCapabilities: {} } });

    conn.close();
  });

  it("fires onClose when the connection closes", async () => {
    const gatewayUrl = await startServer();
    let conn!: ReturnType<typeof connect>;
    await waitFor<void>((resolve) => {
      conn = connect(gatewayUrl, "fake", { reconnect: false, onSessionId: () => resolve() });
    });

    const closePromise = waitFor<{ code: number; reason: string }>((resolve) => conn.onClose(resolve));
    conn.close();
    const event = await closePromise;
    expect(event.code).toBeDefined();
  });
});
