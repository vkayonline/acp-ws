import { describe, expect, it } from "vitest";
import { parseArgs } from "../src/cliArgs.js";

describe("parseArgs", () => {
  it("parses --key value pairs", () => {
    expect(parseArgs(["--host", "0.0.0.0", "--port", "9000"])).toEqual({
      host: "0.0.0.0",
      port: "9000"
    });
  });

  it("treats a flag with no following value as boolean 'true'", () => {
    expect(parseArgs(["--verbose"])).toEqual({ verbose: "true" });
  });

  it("treats a flag immediately followed by another flag as boolean 'true'", () => {
    expect(parseArgs(["--verbose", "--port", "9000"])).toEqual({
      verbose: "true",
      port: "9000"
    });
  });

  it("ignores bare positional arguments not prefixed with --", () => {
    expect(parseArgs(["positional", "--port", "9000"])).toEqual({ port: "9000" });
  });

  it("returns an empty object for no args", () => {
    expect(parseArgs([])).toEqual({});
  });
});
