import { createInterface } from "node:readline";

// Minimal fake ACP agent for integration testing: speaks newline-delimited
// JSON-RPC 2.0 over stdio and responds to the handful of methods the gateway
// relay needs to exercise. Not a spec-complete ACP implementation.
const rl = createInterface({ input: process.stdin });

rl.on("line", (line) => {
  const message = JSON.parse(line);
  const { id, method } = message;

  switch (method) {
    case "initialize":
      reply(id, { protocolVersion: 1, agentCapabilities: {}, pid: process.pid });
      break;
    case "session/new":
      reply(id, { sessionId: "test-session" });
      notify("session/update", { sessionId: "test-session", update: { kind: "agent_message", text: "hi" } });
      break;
    case "session/prompt":
      reply(id, { stopReason: "end_turn" });
      break;
    default:
      reply(id, null, { code: -32601, message: `Method not found: ${method}` });
  }
});

function reply(id, result, error) {
  const message = error ? { jsonrpc: "2.0", id, error } : { jsonrpc: "2.0", id, result };
  process.stdout.write(JSON.stringify(message) + "\n");
}

function notify(method, params) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}
