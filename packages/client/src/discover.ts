import type { AgentListItem } from "./types.js";

export interface DiscoverOptions {
  token?: string;
}

export async function discoverAgents(gatewayUrl: string, options: DiscoverOptions = {}): Promise<AgentListItem[]> {
  const url = new URL("/agents", gatewayUrl);
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Failed to discover agents: ${response.status} ${response.statusText}`);
  }
  return response.json();
}
