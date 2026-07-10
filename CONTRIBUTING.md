# Contributing to acp-ws

Thanks for considering a contribution. This is a small npm workspaces monorepo — the workflow is intentionally lightweight.

## Getting set up

Requires Node.js >= 20.

```bash
git clone https://github.com/vkayonline/acp-ws.git
cd acp-ws
npm install
npm run build
npm test
```

That should complete cleanly before you start making changes.

## Workspace layout

```
packages/
  gateway/    @vkayonline/acp-ws-gateway   — WS<->stdio relay server + CLI, ACP registry fetch/resolve (src/registry/)
  client/     @vkayonline/acp-ws-client    — discovery + connection client
demo/         browser demo app + dev gateway (not published)
```

Each package under `packages/*` is independently publishable to npm and has its own `src/`, `test/`, `package.json`, and `README.md`. `packages/client` depends on `packages/gateway` (both for the `AgentListItem` type and, in its own tests, to spin up a real gateway).

There used to be a third `packages/registry` package. It was folded into `gateway` (as `gateway/src/registry/`) because gateway was its only real runtime consumer — client only ever needed a type from it, which is erased at compile time regardless of which package it comes from. Don't re-split registry logic back out into its own package unless there's a second concrete consumer that needs it without pulling in gateway's `ws`/`cross-spawn`/HTTP-server dependencies.

## Common commands

Run from the repo root; npm workspaces fans these out to every package that defines the script:

```bash
npm run build            # tsc -b, incremental project references build
npm run typecheck        # tsc -b --pretty, no emit
npm test                 # vitest run, all packages/*/test
npm run test:coverage    # vitest run --coverage
```

To scope a command to one workspace: `npm run build -w @vkayonline/acp-ws-gateway`, or `cd packages/gateway && npm run build`.

## Making a change

1. **Write the test first (or alongside).** Every package uses [Vitest](https://vitest.dev). Look at the existing `test/*.test.ts` in the package you're touching for the local conventions (fixtures live in `test/fixtures/`).
2. **Keep modules single-purpose.** Each file in `src/` owns one concern (see each package's README for its module table). Prefer adding a new file over growing an existing one past a single responsibility.
3. **Don't reach across *package* boundaries except through a package's public API** (its `index.ts` barrel export). If `client` needs something from `gateway`, import `@vkayonline/acp-ws-gateway`, not a relative path into `packages/gateway/src`. Within a package (e.g. `gateway/src/routes.ts` importing `gateway/src/registry/index.js`), relative imports are the norm.
4. **Run the full suite before opening a PR:**
   ```bash
   npm run build && npm run typecheck && npm test
   ```
5. **Update the relevant README(s)** if you change a public API, CLI flag, or environment variable.

## Coding conventions

- TypeScript, `strict: true`, ES modules (`type: "module"`, `NodeNext` resolution — internal relative imports need explicit `.js` extensions, e.g. `import { foo } from "./bar.js"`).
- No default exports; prefer named exports re-collected through each package's `src/index.ts`.
- Comments explain *why*, not *what* — see the existing code for the level of comment density expected (e.g. [`agentProcess.ts`](packages/gateway/src/agentProcess.ts) explains a couple of non-obvious platform gotchas).
- Avoid adding a dependency for something a few lines of code can do; when you do add one (like `cross-spawn`), prefer widely-used, actively maintained packages.

## Commit / PR style

- Keep commits focused; one logical change per commit is easier to review than a squash-everything diff.
- PR description should say *why*, not just *what* — link an issue if one exists.
- CI (build + typecheck + test) must be green before merge.

## Reporting bugs / requesting features

Open an issue with: what you expected, what happened instead, and (for bugs) enough to reproduce — OS/Node version matters a lot for `@vkayonline/acp-ws-gateway`, since it spawns subprocesses.

## Security issues

Please don't open a public issue for a security vulnerability — see [SECURITY.md](SECURITY.md).

## License

By contributing, you agree your contributions are licensed under the project's [MIT license](LICENSE).
