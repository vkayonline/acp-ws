import { checkRunnable, fetchRegistry, type AgentListItem } from "./registry/index.js";

export type { AgentListItem } from "./registry/index.js";

export async function listAgents(): Promise<AgentListItem[]> {
  const registry = await fetchRegistry();
  return Promise.all(
    registry.agents.map(async (entry) => {
      const check = await checkRunnable(entry);
      return {
        id: entry.id,
        name: entry.name,
        description: entry.description,
        icon: entry.icon,
        version: entry.version,
        runnable: check.runnable,
        runnableReason: check.reason
      };
    })
  );
}
