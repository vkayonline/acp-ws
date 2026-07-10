# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Project-wide OSS documentation: root and per-package `README.md`s, `LICENSE` (MIT), `CONTRIBUTING.md`, `AGENTS.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`.
- CI workflow (`.github/workflows/ci.yml`) running build/typecheck/test on Ubuntu, Windows, and macOS across Node 20 and 22.
- Test coverage reporting (`npm run test:coverage`) and substantially expanded test coverage across both packages, including a CLI smoke test and binary-distribution download/extract tests.

### Fixed

- **`@vkayonline/acp-ws-gateway`**: agent subprocess spawning now uses `cross-spawn` instead of Node's `shell: true`, fixing a bug where spawning failed on Windows whenever the resolved command's path contained a space (e.g. the default `C:\Program Files\nodejs\node.exe` install location) — this affected every spawned agent on a standard Windows setup. This also removes a latent shell-injection surface from unescaped `spec.args`.
- **`@vkayonline/acp-ws-gateway`** (agent registry resolution): binary-distribution archive extraction no longer passes an absolute Windows path (`C:\...`) directly to `tar -f`, which some `tar` implementations misparse as a remote `host:path` archive spec and fail to open. The archive is now extracted with `cwd` set to its directory and referenced by a bare filename.

### Changed

- Internal workspace dependencies (`@vkayonline/acp-ws-gateway`, `@vkayonline/acp-ws-client`) now use real semver ranges (`^0.1.0`) instead of `"*"`.
- Package manifests gained `description`, `keywords`, `license`, `repository`, `homepage`, `bugs`, and a `files: ["dist"]` allowlist so published tarballs don't include `src`/`test`/build artifacts.
- Folded the standalone `@acp-ws/registry` package into `@vkayonline/acp-ws-gateway` as an internal `src/registry/` module. It had no consumer besides the gateway itself (the client only ever needed a type from it, which is compile-time-erased either way), so keeping it as a separately versioned/published package was pure overhead. Its fetch/resolve API is still exported from the gateway package's public entry point. Down from three published packages to two.

## [0.1.0]

Initial implementation: `@vkayonline/acp-ws-gateway` (WS↔stdio relay server + CLI, with ACP registry fetch/resolve built in), `@vkayonline/acp-ws-client` (discovery + connection client), and the `demo` app.
