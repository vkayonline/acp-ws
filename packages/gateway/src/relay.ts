import type { WebSocket } from "ws";
import type { AgentProcess } from "./agentProcess.js";

const HEARTBEAT_INTERVAL_MS = 30_000;

export interface RelayOptions {
  heartbeatIntervalMs?: number;
  onStderr?: (chunk: string) => void;
  /** Called when the WS closes. The caller decides the agent's fate (kill now, grace period, etc). */
  onClose?: () => void;
}

/**
 * Wires a WebSocket to an agent's stdio, relaying JSON-RPC lines verbatim in
 * both directions. Deliberately does not parse or interpret ACP methods, so
 * new protocol messages pass through without changes here.
 */
export function attachRelay(ws: WebSocket, agent: AgentProcess, options: RelayOptions = {}): void {
  const heartbeatMs = options.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS;
  let alive = true;

  agent.onMessage((line) => {
    if (ws.readyState === ws.OPEN) ws.send(line);
  });

  agent.onStderr((chunk) => {
    options.onStderr?.(chunk);
  });

  agent.onExit(() => {
    if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) ws.close();
  });

  ws.on("message", (data) => {
    agent.send(data.toString());
  });

  ws.on("pong", () => {
    alive = true;
  });

  const heartbeat = setInterval(() => {
    if (!alive) {
      ws.terminate();
      return;
    }
    alive = false;
    ws.ping();
  }, heartbeatMs);

  ws.on("close", () => {
    clearInterval(heartbeat);
    options.onClose?.();
  });
}
