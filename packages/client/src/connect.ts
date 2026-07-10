export interface AcpConnectionOptions {
  token?: string;
  sessionId?: string;
  onSessionId?: (sessionId: string) => void;
  /** Auto-reconnect (with the resumed sessionId) after an unexpected close. Default true. */
  reconnect?: boolean;
  minBackoffMs?: number;
  maxBackoffMs?: number;
}

export interface AcpConnection {
  send(message: unknown): void;
  onMessage(cb: (message: unknown) => void): () => void;
  onClose(cb: (event: { code: number; reason: string }) => void): () => void;
  close(): void;
  readonly sessionId: string | undefined;
}

const SESSION_ANNOUNCE_METHOD = "acp-ws/session";

export function connect(gatewayUrl: string, agentId: string, options: AcpConnectionOptions = {}): AcpConnection {
  const reconnectEnabled = options.reconnect ?? true;
  const minBackoffMs = options.minBackoffMs ?? 500;
  const maxBackoffMs = options.maxBackoffMs ?? 10_000;

  const messageHandlers = new Set<(message: unknown) => void>();
  const closeHandlers = new Set<(event: { code: number; reason: string }) => void>();

  let sessionId = options.sessionId;
  let ws: WebSocket | undefined;
  let outboundQueue: string[] = [];
  let explicitlyClosed = false;
  let backoffMs = minBackoffMs;

  function buildUrl(): string {
    const wsUrl = new URL(gatewayUrl);
    wsUrl.protocol = wsUrl.protocol === "https:" ? "wss:" : "ws:";
    wsUrl.pathname = `/agent/${encodeURIComponent(agentId)}`;
    wsUrl.search = "";
    if (sessionId) wsUrl.searchParams.set("session", sessionId);
    if (options.token) wsUrl.searchParams.set("token", options.token);
    return wsUrl.toString();
  }

  function open(): void {
    const socket = new WebSocket(buildUrl());
    ws = socket;

    // Listeners are attached synchronously here, before any I/O has a chance
    // to run, so no message can arrive before we're ready to receive it.
    socket.addEventListener("open", () => {
      backoffMs = minBackoffMs;
      const pending = outboundQueue;
      outboundQueue = [];
      for (const line of pending) socket.send(line);
    });

    socket.addEventListener("message", (event) => {
      const message = JSON.parse(typeof event.data === "string" ? event.data : "");
      if (message?.method === SESSION_ANNOUNCE_METHOD) {
        sessionId = message.params?.sessionId;
        if (sessionId) options.onSessionId?.(sessionId);
        return;
      }
      for (const handler of messageHandlers) handler(message);
    });

    socket.addEventListener("close", (event) => {
      for (const handler of closeHandlers) handler({ code: event.code, reason: event.reason });
      if (!explicitlyClosed && reconnectEnabled) {
        setTimeout(open, backoffMs);
        backoffMs = Math.min(backoffMs * 2, maxBackoffMs);
      }
    });
  }

  open();

  return {
    send(message: unknown) {
      const line = JSON.stringify(message);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(line);
      } else {
        outboundQueue.push(line);
      }
    },
    onMessage(cb) {
      messageHandlers.add(cb);
      return () => messageHandlers.delete(cb);
    },
    onClose(cb) {
      closeHandlers.add(cb);
      return () => closeHandlers.delete(cb);
    },
    close() {
      explicitlyClosed = true;
      ws?.close();
    },
    get sessionId() {
      return sessionId;
    }
  };
}
