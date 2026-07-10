export interface GatewayConfig {
  host: string;
  port: number;
  authToken?: string;
  /** undefined = no Origin restriction (e.g. local dev); array = strict allowlist */
  allowedOrigins?: string[];
  reconnectGraceMs: number;
}

export interface GatewayConfigOverrides {
  host?: string;
  port?: number;
  authToken?: string;
  allowedOrigins?: string[];
  reconnectGraceMs?: number;
}

export function loadConfig(overrides: GatewayConfigOverrides = {}, env: NodeJS.ProcessEnv = process.env): GatewayConfig {
  return {
    host: overrides.host ?? env.ACP_WS_HOST ?? "127.0.0.1",
    port: overrides.port ?? (env.ACP_WS_PORT ? Number(env.ACP_WS_PORT) : 8787),
    authToken: overrides.authToken ?? env.ACP_WS_TOKEN,
    allowedOrigins:
      overrides.allowedOrigins ??
      (env.ACP_WS_ALLOWED_ORIGINS
        ? env.ACP_WS_ALLOWED_ORIGINS.split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined),
    reconnectGraceMs: overrides.reconnectGraceMs ?? (env.ACP_WS_RECONNECT_GRACE_MS ? Number(env.ACP_WS_RECONNECT_GRACE_MS) : 10_000)
  };
}
