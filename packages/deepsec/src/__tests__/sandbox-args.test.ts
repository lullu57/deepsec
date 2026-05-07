import { describe, expect, it } from "vitest";
import { extractFlag, extractReinvestigate, hasFlag } from "../commands/sandbox-process.js";

describe("sandbox passthrough arg helpers", () => {
  it("extracts space-separated and equals-form flag values", () => {
    expect(extractFlag(["--agent", "codex"], "--agent")).toBe("codex");
    expect(extractFlag(["--agent=codex"], "--agent")).toBe("codex");
    expect(extractFlag(["--codex-auth=subscription"], "--codex-auth")).toBe("subscription");
    expect(extractFlag(["--limit", "--force"], "--limit")).toBeUndefined();
  });

  it("detects bare and equals-form boolean flags", () => {
    expect(hasFlag(["--force"], "--force")).toBe(true);
    expect(hasFlag(["--force=true"], "--force")).toBe(true);
    expect(hasFlag(["--filter=src"], "--force")).toBe(false);
  });

  it("extracts reinvestigate optional args in both forms", () => {
    expect(extractReinvestigate(["--reinvestigate"])).toBe(true);
    expect(extractReinvestigate(["--reinvestigate", "2"])).toBe(2);
    expect(extractReinvestigate(["--reinvestigate=2"])).toBe(2);
  });
});
