import http from "node:http";
import { WebSocketServer } from "ws";
import { spawnAgent } from "./agentProcess.js";
import { extractToken, isOriginAllowed, isTokenValid } from "./auth.js";
import { type GatewayConfig, loadConfig } from "./config.js";
import { fetchRegistry, resolveSpawnSpec, type SpawnSpec } from "./registry/index.js";
import { listAgents, type AgentListItem } from "./routes.js";
import { SessionPool } from "./sessionPool.js";

export interface GatewayServerOptions {
  config?: GatewayConfig;
  resolveAgent?: (agentId: string) => Promise<SpawnSpec>;
  listAgents?: () => Promise<AgentListItem[]>;
  onStderr?: (agentId: string, chunk: string) => void;
}

export function createGatewayServer(options: GatewayServerOptions = {}): http.Server {
  const config = options.config ?? loadConfig();
  const resolveAgent = options.resolveAgent ?? defaultResolveAgent;
  const listAgentsFn = options.listAgents ?? listAgents;
  const sessionPool = new SessionPool(config.reconnectGraceMs);

  const server = http.createServer((req, res) => {
    const origin = req.headers.origin as string | undefined;
    applyCors(res, origin, config);

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const pathname = (req.url ?? "").split("?")[0];
    if (req.method === "GET" && pathname === "/agents") {
      if (!isOriginAllowed(origin, config.allowedOrigins)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const url = new URL(req.url ?? "", "http://localhost");
      const token = extractToken(req.headers.authorization as string | undefined, url.searchParams.get("token") ?? undefined);
      if (!isTokenValid(token, config.authToken)) {
        res.writeHead(401);
        res.end();
        return;
      }
      listAgentsFn()
        .then((agents) => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(agents));
        })
        .catch((err: Error) => {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: err.message }));
        });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "", "http://localhost");
    const match = url.pathname.match(/^\/agent\/([^/]+)$/);
    if (!match) {
      socket.destroy();
      return;
    }
    const agentId = decodeURIComponent(match[1]);
    const origin = req.headers.origin as string | undefined;

    if (!isOriginAllowed(origin, config.allowedOrigins)) {
      socket.destroy();
      return;
    }
    const token = extractToken(req.headers.authorization as string | undefined, url.searchParams.get("token") ?? undefined);
    if (!isTokenValid(token, config.authToken)) {
      socket.destroy();
      return;
    }
    const sessionId = url.searchParams.get("session") ?? undefined;

    wss.handleUpgrade(req, socket, head, (ws) => {
      resolveAgent(agentId)
        .then((spec) => {
          sessionPool.attach(ws, sessionId, () => spawnAgent(spec), {
            onStderr: (chunk) => options.onStderr?.(agentId, chunk)
          });
        })
        .catch((err: Error) => {
          ws.close(1011, err.message.slice(0, 120));
        });
    });
  });

  return server;
}

function applyCors(res: http.ServerResponse, origin: string | undefined, config: GatewayConfig): void {
  if (origin && isOriginAllowed(origin, config.allowedOrigins)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
}

async function defaultResolveAgent(agentId: string): Promise<SpawnSpec> {
  const registry = await fetchRegistry();
  const entry = registry.agents.find((a) => a.id === agentId);
  if (!entry) throw new Error(`Unknown agent id: ${agentId}`);
  return resolveSpawnSpec(entry);
}
