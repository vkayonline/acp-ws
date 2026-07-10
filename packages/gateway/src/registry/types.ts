import { z } from "zod";

export const NpxDistributionSchema = z.object({
  package: z.string(),
  args: z.array(z.string()).optional()
});

export const UvxDistributionSchema = z.object({
  package: z.string(),
  args: z.array(z.string()).optional()
});

export const BinaryTargetSchema = z.object({
  archive: z.string(),
  cmd: z.string(),
  args: z.array(z.string()).optional(),
  env: z.record(z.string()).optional()
});

export const DistributionSchema = z.object({
  npx: NpxDistributionSchema.optional(),
  uvx: UvxDistributionSchema.optional(),
  binary: z.record(BinaryTargetSchema).optional()
});

export const RegistryEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  description: z.string().optional(),
  repository: z.string().optional(),
  website: z.string().optional(),
  authors: z.array(z.string()).optional(),
  license: z.string().optional(),
  icon: z.string().optional(),
  distribution: DistributionSchema
});

export const RegistrySchema = z.object({
  version: z.string(),
  agents: z.array(RegistryEntrySchema),
  extensions: z.array(z.unknown()).optional()
});

export type Distribution = z.infer<typeof DistributionSchema>;
export type BinaryTarget = z.infer<typeof BinaryTargetSchema>;
export type RegistryEntry = z.infer<typeof RegistryEntrySchema>;
export type Registry = z.infer<typeof RegistrySchema>;

export interface SpawnSpec {
  cmd: string;
  args: string[];
  env: Record<string, string>;
}

export interface RunnableCheck {
  runnable: boolean;
  method?: "npx" | "uvx" | "binary";
  reason?: string;
}

/**
 * UI-friendly projection of a RegistryEntry plus its runnability, as served
 * by @vkayonline/acp-ws-gateway's `GET /agents` and consumed by @vkayonline/acp-ws-client. Defined
 * once here so gateway (producer) and client (consumer) share a single
 * source of truth for this wire type instead of hand-duplicating it.
 */
export interface AgentListItem {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  version: string;
  runnable: boolean;
  runnableReason?: string;
}
