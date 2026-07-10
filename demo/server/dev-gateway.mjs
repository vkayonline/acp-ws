import path from "node:path";
import { fileURLToPath } from "node:url";
import { createGatewayServer } from "@vkayonline/acp-ws-gateway";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const echoAgentPath = path.join(__dirname, "echo-agent.mjs");

const server = createGatewayServer({
  config: {
    host: "127.0.0.1",
    port: 8787,
    reconnectGraceMs: 10_000,
    allowedOrigins: ["http://localhost:5174", "http://127.0.0.1:5174"]
  },
  resolveAgent: async () => ({ cmd: process.execPath, args: [echoAgentPath], env: process.env }),
  listAgents: async () => [
    {
      id: "echo",
      name: "Echo Agent (demo)",
      description: "Echoes back whatever you send it. Proves the discovery + WS relay pipeline end to end.",
      version: "0.1.0",
      runnable: true
    }
  ],
  onStderr: (agentId, chunk) => process.stderr.write(`[${agentId}] ${chunk}`)
});

server.listen(8787, "127.0.0.1", () => {
  console.log("acp-ws demo gateway listening on http://127.0.0.1:8787");
});
