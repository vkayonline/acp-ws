#!/usr/bin/env node
import { parseArgs } from "./cliArgs.js";
import { loadConfig } from "./config.js";
import { createGatewayServer } from "./server.js";

const args = parseArgs(process.argv.slice(2));

const config = loadConfig({
  host: args.host,
  port: args.port ? Number(args.port) : undefined,
  authToken: args.token,
  allowedOrigins: args["allow-origin"] ? args["allow-origin"].split(",").map((s) => s.trim()) : undefined,
  reconnectGraceMs: args["reconnect-grace-ms"] ? Number(args["reconnect-grace-ms"]) : undefined
});

const server = createGatewayServer({
  config,
  onStderr: (agentId, chunk) => {
    process.stderr.write(`[${agentId}] ${chunk}`);
  }
});

server.listen(config.port, config.host, () => {
  console.log(`acp-ws-gateway listening on ws://${config.host}:${config.port}`);
  if (!config.authToken) console.log("warning: no auth token configured (--token / ACP_WS_TOKEN)");
  if (!config.allowedOrigins) console.log("warning: no Origin allowlist configured (--allow-origin / ACP_WS_ALLOWED_ORIGINS)");
});
