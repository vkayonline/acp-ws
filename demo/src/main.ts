import { type AcpConnection, connect, discoverAgents } from "@vkayonline/acp-ws-client";

const gatewayInput = document.querySelector<HTMLInputElement>("#gatewayUrl")!;
const discoverBtn = document.querySelector<HTMLButtonElement>("#discoverBtn")!;
const agentList = document.querySelector<HTMLUListElement>("#agentList")!;
const chat = document.querySelector<HTMLDivElement>("#chat")!;
const log = document.querySelector<HTMLDivElement>("#log")!;
const promptInput = document.querySelector<HTMLInputElement>("#promptInput")!;
const sendBtn = document.querySelector<HTMLButtonElement>("#sendBtn")!;

let conn: AcpConnection | undefined;
let nextId = 1;
let sessionId: string | undefined;

function appendLog(text: string): void {
  log.textContent += text + "\n";
  log.scrollTop = log.scrollHeight;
}

function send(method: string, params: unknown): void {
  conn?.send({ jsonrpc: "2.0", id: nextId++, method, params });
}

function connectToAgent(agentId: string): void {
  conn?.close();
  log.textContent = "";
  chat.style.display = "block";
  sessionId = undefined;

  conn = connect(gatewayInput.value, agentId, {
    onSessionId: (id) => appendLog(`[relay session] ${id}`)
  });

  conn.onMessage((message: any) => {
    appendLog(`< ${JSON.stringify(message)}`);
    if (message.result?.sessionId) sessionId = message.result.sessionId;
    const chunk = message.params?.update?.content?.text;
    if (chunk) appendLog(`agent: ${chunk}`);
  });

  conn.onClose(({ code, reason }) => appendLog(`[closed] ${code} ${reason}`));

  send("initialize", {});
  send("session/new", {});
}

discoverBtn.addEventListener("click", async () => {
  agentList.innerHTML = "";
  const agents = await discoverAgents(gatewayInput.value);
  for (const agent of agents) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.textContent = agent.runnable ? agent.name : `${agent.name} (not runnable: ${agent.runnableReason})`;
    btn.disabled = !agent.runnable;
    btn.addEventListener("click", () => connectToAgent(agent.id));
    li.appendChild(btn);
    agentList.appendChild(li);
  }
});

sendBtn.addEventListener("click", () => {
  const text = promptInput.value;
  if (!text || !conn) return;
  appendLog(`> ${text}`);
  send("session/prompt", { sessionId, prompt: [{ type: "text", text }] });
  promptInput.value = "";
});
