import { createInterface } from "node:readline";

const rl = createInterface({ input: process.stdin });

rl.on("line", (line) => {
  const message = JSON.parse(line);
  const { id, method } = message;

  switch (method) {
    case "initialize":
      reply(id, { protocolVersion: 1, agentCapabilities: {} });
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
