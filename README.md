# acp-ws

[![CI](https://github.com/vkayonline/acp-ws/actions/workflows/ci.yml/badge.svg)](https://github.com/vkayonline/acp-ws/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node >=20](https://img.shields.io/badge/node-%3E%3D20-brightgreen)](package.json)

> **acp-ws** exposes [Agent Client Protocol](https://agentclientprotocol.com) (ACP) agents — which normally speak JSON-RPC over stdio — to browsers and other environments that can only speak WebSocket.

## Why

ACP agents are spawned as local subprocesses and talk newline-delimited JSON-RPC over stdin/stdout. That's a great fit for CLIs and desktop apps, but a browser tab can't spawn a process or read stdio. **acp-ws** bridges the gap: a small gateway process spawns and owns the agent subprocess, and relays its stdio traffic verbatim over a WebSocket connection that any browser (or other WS client) can use.

## How it fits together

```
 ┌────────────┐   discover / connect (WS)   ┌────────────┐   stdio (JSON-RPC)   ┌─────────────┐
 │ acp-ws-    │ ─────────────────────────▶  │ acp-ws-    │ ───────────────────▶ │  ACP agent  │
 │ client     │ ◀─────────────────────────  │ gateway    │ ◀─────────────────── │  subprocess │
 └────────────┘                             └────────────┘                     └─────────────┘
                                              │
                                              ▼ fetches + resolves spawn specs from
                                              the ACP agent registry (bundled in)
```

- **[`@vkayonline/acp-ws-gateway`](packages/gateway)** — an HTTP + WebSocket server. Fetches the [ACP agent registry](https://agentclientprotocol.com) and resolves how to run a given entry (`npx`, `uvx`, or a platform binary), then serves `GET /agents` (the runnable agent list) and `WS /agent/:id` (a live relay to a spawned agent's stdio). Handles token auth, Origin allowlisting, and keeps an agent alive for a grace period across reconnects so a sleeping browser tab can resume its session. Registry fetch/resolve logic lives under `src/registry/` and is also exported from the package's public API for anyone embedding the gateway who wants to check runnability directly (see [`packages/gateway/README.md`](packages/gateway#readme)).
- **[`@vkayonline/acp-ws-client`](packages/client)** — a small client for discovering agents and opening a resilient (auto-reconnecting) WebSocket connection to one, from a browser or Node.
- **[`demo`](demo)** — a minimal browser chat UI plus a dev gateway wired to a fake "echo" agent, to see the whole pipeline running end to end without needing a real registry agent or API key.

## Quickstart

Requires Node.js >= 20.

```bash
npm install
npm run build
```

Run the whole thing end to end using the demo's echo agent (no external registry or API keys required):

```bash
# terminal 1: a gateway pointed at the demo's built-in echo agent
npm run gateway -w demo

# terminal 2: the browser demo UI
npm run dev -w demo
```

Open the demo UI, click **Discover agents**, pick **Echo Agent (demo)**, and send a message — it round-trips through gateway → subprocess → gateway → browser.

To point the gateway at real registry agents instead of the demo's fake one, run the packaged CLI:

```bash
npx acp-ws-gateway --port 8787 --token <your-token> --allow-origin https://your-app.example
```

See [`@vkayonline/acp-ws-gateway`](packages/gateway#readme) for the full CLI/config reference.

## Development

```bash
npm run build       # build all workspaces (tsc -b, incremental)
npm run typecheck   # project-references typecheck across the workspace
npm test            # run the vitest suite (packages/*/test)
npm run test:coverage
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full dev workflow, and [AGENTS.md](AGENTS.md) if you're an AI coding agent working in this repo.

## Packages

| Package | Version | Description |
|---|---|---|
| [`@vkayonline/acp-ws-gateway`](packages/gateway) | 0.1.0 | WS↔stdio relay gateway server + CLI, with agent registry fetch/resolve built in |
| [`@vkayonline/acp-ws-client`](packages/client) | 0.1.0 | Browser/Node client for discovery + connection |

## Status

Early (`0.1.0`). The core discover → connect → relay → reconnect path is implemented and tested; APIs may still change before `1.0.0`.

## License

[MIT](LICENSE) © acp-ws contributors
