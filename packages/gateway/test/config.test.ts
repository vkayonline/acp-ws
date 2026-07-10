import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("applies defaults when nothing is set", () => {
    const config = loadConfig({}, {});
    expect(config).toEqual({
      host: "127.0.0.1",
      port: 8787,
      authToken: undefined,
      allowedOrigins: undefined,
      reconnectGraceMs: 10_000
    });
  });

  it("reads values from env vars", () => {
    const config = loadConfig(
      {},
      {
        ACP_WS_HOST: "0.0.0.0",
        ACP_WS_PORT: "9000",
        ACP_WS_TOKEN: "abc123",
        ACP_WS_ALLOWED_ORIGINS: "https://a.example, https://b.example",
        ACP_WS_RECONNECT_GRACE_MS: "5000"
      }
    );
    expect(config).toEqual({
      host: "0.0.0.0",
      port: 9000,
      authToken: "abc123",
      allowedOrigins: ["https://a.example", "https://b.example"],
      reconnectGraceMs: 5000
    });
  });

  it("lets explicit overrides win over env vars", () => {
    const config = loadConfig({ port: 1234 }, { ACP_WS_PORT: "9000" });
    expect(config.port).toBe(1234);
  });
});
