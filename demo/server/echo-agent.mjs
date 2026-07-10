import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";

// Minimal demo ACP-like stdio agent: echoes back whatever text it's prompted
// with. Exists to prove the discovery + gateway + WS relay pipeline works
// end to end in a browser, without needing a real registry agent + API key.
const rl = createInterface({ input: process.stdin });

rl.on("line", (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = message;

  switch (method) {
    case "initialize":
      reply(id, { protocolVersion: 1, agentCapabilities: { promptCapabilities: { text: true } } });
      break;
    case "session/new":
      reply(id, { sessionId: randomUUID() });
      break;
    case "session/prompt": {
      const text = extractText(params?.prompt);
      notify("session/update", {
        sessionId: params?.sessionId,
        update: { kind: "agent_message_chunk", content: { type: "text", text: `Echo: ${text}` } }
      });
      reply(id, { stopReason: "end_turn" });
      break;
    }
    default:
      reply(id, null, { code: -32601, message: `Method not found: ${method}` });
  }
});

function extractText(prompt) {
  if (!Array.isArray(prompt)) return "";
  return prompt
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join(" ");
}

function reply(id, result, error) {
  const message = error ? { jsonrpc: "2.0", id, error } : { jsonrpc: "2.0", id, result };
  process.stdout.write(JSON.stringify(message) + "\n");
}

function notify(method, params) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}
