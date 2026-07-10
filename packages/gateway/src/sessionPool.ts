import { randomUUID } from "node:crypto";
import type { WebSocket } from "ws";
import type { AgentProcess } from "./agentProcess.js";
import { attachRelay, type RelayOptions } from "./relay.js";

interface PooledSession {
  agent: AgentProcess;
  graceTimer?: NodeJS.Timeout;
}

/**
 * Keeps an agent process alive for a grace period after its WS disconnects,
 * so a PWA that drops connection (tab sleep, network blip) can resume the
 * same agent/session instead of losing in-flight state.
 */
export class SessionPool {
  private sessions = new Map<string, PooledSession>();

  constructor(private graceMs: number) {}

  attach(
    ws: WebSocket,
    requestedSessionId: string | undefined,
    createAgent: () => AgentProcess,
    relayOptions: RelayOptions = {}
  ): string {
    const id = requestedSessionId ?? randomUUID();
    let pooled = this.sessions.get(id);

    if (pooled) {
      clearTimeout(pooled.graceTimer);
      pooled.graceTimer = undefined;
    } else {
      pooled = { agent: createAgent() };
      this.sessions.set(id, pooled);
      pooled.agent.onExit(() => {
        const current = this.sessions.get(id);
        if (current) clearTimeout(current.graceTimer);
        this.sessions.delete(id);
      });
    }

    ws.send(JSON.stringify({ jsonrpc: "2.0", method: "acp-ws/session", params: { sessionId: id } }));

    attachRelay(ws, pooled.agent, {
      ...relayOptions,
      onClose: () => {
        const current = this.sessions.get(id);
        if (!current) return;
        if (this.graceMs <= 0) {
          current.agent.kill();
          this.sessions.delete(id);
          return;
        }
        current.graceTimer = setTimeout(() => {
          current.agent.kill();
          this.sessions.delete(id);
        }, this.graceMs);
        current.graceTimer.unref?.();
      }
    });

    return id;
  }

  get size(): number {
    return this.sessions.size;
  }
}
