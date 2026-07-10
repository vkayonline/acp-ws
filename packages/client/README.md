# @vkayonline/acp-ws-client

Discover [ACP](https://agentclientprotocol.com) agents behind an [`@vkayonline/acp-ws-gateway`](../gateway) and open a resilient WebSocket connection to one — from a browser or Node.

Part of the [acp-ws](../../#readme) workspace.

## Install

```bash
npm install @vkayonline/acp-ws-client
```

## Usage

```ts
import { discoverAgents, connect } from "@vkayonline/acp-ws-client";

const agents = await discoverAgents("http://127.0.0.1:8787", { token: "s3cret" });
// [{ id, name, description?, icon?, version, runnable, runnableReason? }, ...]

const conn = connect("http://127.0.0.1:8787", agents[0].id, {
  token: "s3cret",
  onSessionId: (sessionId) => console.log("resumable session:", sessionId)
});

conn.onMessage((message) => console.log("<", message));
conn.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });

// later, to end the conversation and stop auto-reconnecting:
conn.close();
```

### `discoverAgents(gatewayUrl, options?)`

`GET`s `<gatewayUrl>/agents` and returns the parsed `AgentListItem[]`. Pass `options.token` to send it as a `Bearer` `Authorization` header.

### `connect(gatewayUrl, agentId, options?)`

Opens a WebSocket to `<gatewayUrl>/agent/:agentId` and returns an `AcpConnection`:

- `send(message)` — JSON-stringifies and sends; queues messages if the socket isn't open yet (including during a reconnect) and flushes them on `open`.
- `onMessage(cb)` / `onClose(cb)` — subscribe; both return an unsubscribe function. The gateway's `acp-ws/session` announce frame is intercepted internally (to populate `sessionId` / call `onSessionId`) and is **not** forwarded to `onMessage` listeners.
- `close()` — closes the socket and disables auto-reconnect.
- `.sessionId` — the current resumable session id, once known.

| Option | Default | |
|---|---|---|
| `token` | *(none)* | Sent as `?token=` on the WS URL (browsers can't set custom headers on a WS handshake) |
| `sessionId` | *(none)* | Resume a specific prior session instead of starting a new one |
| `onSessionId` | *(none)* | Called whenever the session id is (re)announced by the gateway |
| `reconnect` | `true` | Auto-reconnect with exponential backoff after an unexpected close |
| `minBackoffMs` / `maxBackoffMs` | `500` / `10000` | Backoff bounds |

## License

MIT — see the [repository LICENSE](../../LICENSE).
