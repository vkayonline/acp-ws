# @vkayonline/acp-ws-gateway

An HTTP + WebSocket server that spawns [ACP](https://agentclientprotocol.com) agents as subprocesses and relays their stdio JSON-RPC traffic to WebSocket clients. Handles agent discovery, token auth, Origin allowlisting, and session resumption across reconnects.

Part of the [acp-ws](../../#readme) workspace.

## Install

```bash
npm install @vkayonline/acp-ws-gateway
```

## CLI

```bash
npx acp-ws-gateway [--host 127.0.0.1] [--port 8787] [--token <secret>] [--allow-origin a,b] [--reconnect-grace-ms 10000]
```

| Flag | Env var | Default | |
|---|---|---|---|
| `--host` | `ACP_WS_HOST` | `127.0.0.1` | Listen address |
| `--port` | `ACP_WS_PORT` | `8787` | Listen port |
| `--token` | `ACP_WS_TOKEN` | *(none)* | Bearer token required on `GET /agents` and `WS /agent/:id`. **Strongly recommended outside local dev** — without it, anyone who can reach the gateway can spawn arbitrary registry agents. |
| `--allow-origin` | `ACP_WS_ALLOWED_ORIGINS` | *(none = any origin)* | Comma-separated list of allowed browser `Origin` values. **Strongly recommended when a browser is the client** — without it, any web page can connect. |
| `--reconnect-grace-ms` | `ACP_WS_RECONNECT_GRACE_MS` | `10000` | How long a disconnected session's agent process stays alive, waiting for the client to reconnect, before being killed |

CLI flags take precedence over environment variables.

## Programmatic usage

```ts
import { createGatewayServer } from "@vkayonline/acp-ws-gateway";

const server = createGatewayServer({
  config: { host: "127.0.0.1", port: 8787, reconnectGraceMs: 10_000 },
  onStderr: (agentId, chunk) => process.stderr.write(`[${agentId}] ${chunk}`)
});

server.listen(8787, "127.0.0.1");
```

`createGatewayServer(options)` accepts:

- `config?: GatewayConfig` — defaults to `loadConfig()` (CLI/env, see table above)
- `resolveAgent?: (agentId) => Promise<SpawnSpec>` — defaults to looking the agent up in the ACP registry (see below). Override to spawn from a custom source (see the [`demo`](../../demo)'s dev gateway).
- `listAgents?: () => Promise<AgentListItem[]>` — defaults to listing + runnability-checking every registry agent. Override to serve a custom/fixed agent list.
- `onStderr?: (agentId, chunk) => void` — called with each chunk of an agent subprocess's stderr

## Agent registry (fetch + resolve)

The gateway's default `resolveAgent`/`listAgents` are backed by an internal ACP registry client (`src/registry/`) that's also exported from this package's public API, for anyone embedding the gateway who wants to check runnability or resolve a spawn spec directly:

```ts
import { fetchRegistry, checkRunnable, resolveSpawnSpec } from "@vkayonline/acp-ws-gateway";

const registry = await fetchRegistry();

for (const entry of registry.agents) {
  const check = await checkRunnable(entry);
  if (!check.runnable) {
    console.log(`${entry.id}: not runnable (${check.reason})`);
    continue;
  }

  const spec = await resolveSpawnSpec(entry);
  // spec: { cmd, args, env } — this is exactly what agentProcess.ts's spawnAgent() consumes
}
```

### `fetchRegistry(options?)`

Fetches `registry.json` from the ACP registry CDN (or a custom `url`), validates it against `RegistrySchema` (zod), and caches the parsed result to disk (`os.tmpdir()` by default) for `ttlMs` (default 1 hour, matching the registry's own update cadence).

| Option | Default | |
|---|---|---|
| `url` | ACP registry CDN | Override for testing or a private registry mirror |
| `cachePath` | `<tmpdir>/acp-ws-registry-cache.json` | Where the cached copy lives |
| `ttlMs` | `3_600_000` (1h) | How long a cached copy is considered fresh |
| `forceRefresh` | `false` | Skip the cache and always re-fetch |

### `checkRunnable(entry)`

Returns `{ runnable: boolean, method?, reason? }` by checking whether `npx`/`uvx` are on `PATH`, or whether a binary distribution exists for the current OS/arch. This is what backs each `AgentListItem.runnable`/`runnableReason`.

### `resolveSpawnSpec(entry, options?)`

Returns a `SpawnSpec` (`{ cmd, args, env }`) ready to hand to a process spawner:

- **npx entries** → `npx -y <package> [...args]`
- **uvx entries** → `uvx <package> [...args]`
- **binary entries** → downloads and extracts the platform archive into a cache directory (`options.cacheDir`, default `<tmpdir>/acp-ws-agent-cache/<id>/<version>/<platform>`) on first use, then returns the extracted `cmd`/`args`/`env`.

`options.env` is merged over `process.env` (and, for binaries, further overridden by any `env` declared on the binary target).

## HTTP/WS surface

- **`GET /agents`** → `AgentListItem[]` (id, name, description, version, runnable, runnableReason)
- **`WS /agent/:id[?session=<id>][?token=<token>]`** → on connect, immediately sends a `{ method: "acp-ws/session", params: { sessionId } }` announce frame, then relays every subsequent WS message verbatim to the agent's stdin (newline-appended) and every stdout line verbatim back over the socket. Reconnecting with the same `?session=` id within the configured grace period resumes the same agent process instead of spawning a new one.

Both endpoints accept the token as an `Authorization: Bearer <token>` header or a `?token=` query param (browsers can't set custom headers on a WebSocket handshake, so the query param exists for that case).

## Architecture

| Module | Responsibility |
|---|---|
| [`registry/`](src/registry) | ACP registry fetch (`fetchRegistry.ts`), schema + types (`types.ts`), tool/binary availability (`platform.ts`), and spawn-spec resolution (`resolve.ts`) — see "Agent registry" above |
| [`config.ts`](src/config.ts) | CLI/env → `GatewayConfig` |
| [`auth.ts`](src/auth.ts) | Origin allowlist + constant-time token check |
| [`routes.ts`](src/routes.ts) | `GET /agents` response building |
| [`agentProcess.ts`](src/agentProcess.ts) | Spawns an agent subprocess (via `cross-spawn`, safe on Windows) and exposes it as a line-oriented stdio event source |
| [`relay.ts`](src/relay.ts) | Wires one WebSocket to one `AgentProcess`, plus a ping/pong heartbeat |
| [`sessionPool.ts`](src/sessionPool.ts) | Keeps an agent alive across a reconnect grace period, keyed by session id |
| [`server.ts`](src/server.ts) | HTTP server + WS upgrade handling, ties the above together |
| [`cliArgs.ts`](src/cliArgs.ts) | Pure `--flag value` argv parsing, used by `cli.ts` |
| [`cli.ts`](src/cli.ts) | `acp-ws-gateway` bin entry point |

## License

MIT — see the [repository LICENSE](../../LICENSE).
