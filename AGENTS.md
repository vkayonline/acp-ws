# AGENTS.md

Instructions for AI coding agents (Claude Code, Cursor, Copilot, etc.) working in this repository. Human contributors should read [CONTRIBUTING.md](CONTRIBUTING.md) instead (this file assumes that context and adds agent-specific notes).

## What this repo is

`acp-ws` is an npm workspaces monorepo, Node >= 20, TypeScript `strict` throughout. Two publishable packages (`packages/gateway`, `packages/client`) implement a WebSocket gateway/bridge for the Agent Client Protocol, plus a `demo` app that isn't published. `gateway` bundles ACP registry fetch/resolve logic internally under `src/registry/` — it isn't a separate package (see the root [README.md](README.md) for why). See the root README for the architecture diagram and [CONTRIBUTING.md](CONTRIBUTING.md) for the full workflow.

## Setup / verification commands

Always run these from the repo root:

```bash
npm install
npm run build       # tsc -b — must succeed before tests are meaningful (tests import from src/*.ts directly via ts-node-free ESM, but cross-package imports resolve through built dist/)
npm run typecheck   # tsc -b --pretty, no emit
npm test            # vitest run
```

Treat all three as required before considering a change complete. `npm test` alone is not sufficient — `typecheck` catches issues `vitest` won't (e.g. an unused import doesn't fail a test but will fail `tsc -b --pretty` under `strict`).

## Module boundaries — do not violate

- Never import across a *package* boundary via a relative path (e.g. `../../gateway/src/server.js` from inside `client`). Always import the sibling package's public API: `import { createGatewayServer } from "@vkayonline/acp-ws-gateway"`.
- Within a package, each `src/*.ts` file (or submodule directory, like `gateway/src/registry/`) owns one concern. See each package's README "Architecture"/module table before adding code — prefer a new file to growing an existing one past its single responsibility. Files within the same package import each other by relative path (`./registry/index.js`, not the package name).
- `type: "module"` + `moduleResolution: "NodeNext"` everywhere: relative imports **must** include the `.js` extension even though the source file is `.ts` (e.g. `import { loadConfig } from "./config.js"`). Omitting it compiles under some tools but fails Node's ESM loader at runtime.

## Known platform pitfalls (read before touching process-spawning code)

`packages/gateway/src/agentProcess.ts` spawns arbitrary agent subprocesses (often `npx`/`uvx`, which are `.cmd` shims on Windows). It uses `cross-spawn`, **not** `node:child_process`'s `shell: true`, deliberately:

- Node's `shell: true` on Windows string-concatenates command + args without quoting the command itself. If the resolved command path contains a space (e.g. Node installed under `C:\Program Files\nodejs\node.exe`, which is the default), the spawn silently breaks — this was a real bug here, not a hypothetical, and it's what made the integration tests time out before the fix.
- `shell: true` also passes `args` through a real shell, which is a command-injection risk if any arg is influenced by registry data.

If you need to change how agents are spawned, keep using `cross-spawn` (or another library with the same Windows `.cmd` resolution guarantees) rather than reintroducing `shell: true`.

## Test conventions

- Vitest, config at root [`vitest.config.ts`](vitest.config.ts), globbing `packages/*/test/**/*.test.ts`.
- Fixtures (fake stdio agents, sample registry JSON) live in each package's `test/fixtures/`. `packages/gateway/test/fixtures/fake-agent.mjs` and `packages/client/test/fixtures/fake-agent.mjs` are near-duplicates by design — each package's tests are self-contained and don't depend on another package's test fixtures.
- Integration tests spawn real child processes and real WebSocket servers on `127.0.0.1:0` (ephemeral port) — don't mock these away with vi.mock unless you're specifically unit-testing pure logic; the whole point of `server.integration.test.ts` is to exercise the real spawn → stdio → WS path.
- Always add or update a test alongside a behavior change. If you find yourself unable to write one (e.g. a change is purely cosmetic), say so explicitly rather than skipping silently.

## Docs to keep in sync

If you change a public API, CLI flag, or environment variable, update:

- The owning package's `README.md`
- The root `README.md`, if it affects the quickstart or architecture diagram
- `CHANGELOG.md`, under `[Unreleased]`

## Things not to do without being asked

- Don't run `npm publish` or anything that pushes to a registry or remote.
- Don't add a new dependency for something a handful of lines of stdlib code can do.
- Don't change the license, package scope (`@vkayonline/*`), or `publishConfig` without explicit instruction — these are deliberate, human decisions.
