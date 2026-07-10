# Security Policy

## Supported versions

`acp-ws` is pre-1.0 (`0.x`). Only the latest published `0.x` release of each package receives security fixes.

## Reporting a vulnerability

**Please do not open a public GitHub issue for a security vulnerability.**

Instead, report it privately using GitHub's "Report a vulnerability" flow under the repository's Security tab, if enabled, or by contacting a maintainer directly. Include:

- The package(s) and version(s) affected
- Steps to reproduce, or a proof of concept
- The potential impact as you understand it

You should get an acknowledgement within a few days. We'll keep you posted as we investigate and fix the issue, and credit you in the fix's changelog entry unless you'd prefer otherwise.

## Scope notes specific to this project

`@vkayonline/acp-ws-gateway` spawns local subprocesses on behalf of network clients and relays arbitrary bytes between a WebSocket and a process's stdin/stdout. Relevant areas for security review:

- **Token auth** (`packages/gateway/src/auth.ts`) — the `--token`/`ACP_WS_TOKEN` bearer check gates both `GET /agents` and the `WS /agent/:id` upgrade. Running a gateway reachable beyond `localhost` without a token allows anyone who can reach it to spawn arbitrary registry agents.
- **Origin allowlisting** (`packages/gateway/src/auth.ts`, `isOriginAllowed`) — without `--allow-origin`/`ACP_WS_ALLOWED_ORIGINS`, any web page can open a WebSocket to the gateway. Recommended whenever a browser is the client.
- **Process spawning** (`packages/gateway/src/agentProcess.ts`) — uses `cross-spawn` rather than `child_process`'s `shell: true`, specifically to avoid passing agent arguments through a shell (see [AGENTS.md](AGENTS.md) for why). A regression here (reintroducing `shell: true`, or interpolating untrusted input into a shell command) would be a command-injection vulnerability.
- **Binary distribution downloads** (`packages/gateway/src/registry/resolve.ts`) — downloads and extracts (`tar -xf`) archives from URLs declared in registry entries. A compromised or malicious registry entry could point at an archive containing a path-traversal payload; this repo currently relies on the registry source being trusted rather than sandboxing extraction.

Reports touching any of the above are especially welcome.
