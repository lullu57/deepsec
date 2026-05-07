import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { __codexTest } from "../agents/codex-sdk.js";

describe("Codex auth invocation", () => {
  let saved: Record<string, string | undefined>;
  let userCodexHome: string;

  beforeEach(() => {
    saved = {
      ANTHROPIC_AUTH_TOKEN: process.env.ANTHROPIC_AUTH_TOKEN,
      ANTHROPIC_BASE_URL: process.env.ANTHROPIC_BASE_URL,
      AI_GATEWAY_API_KEY: process.env.AI_GATEWAY_API_KEY,
      NODE_OPTIONS: process.env.NODE_OPTIONS,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      OPENAI_BASE_URL: process.env.OPENAI_BASE_URL,
      CODEX_HOME: process.env.CODEX_HOME,
    };
    for (const k of Object.keys(saved)) delete process.env[k];
    userCodexHome = fs.mkdtempSync(path.join(os.tmpdir(), "deepsec-user-codex-home-"));
    fs.writeFileSync(path.join(userCodexHome, "auth.json"), JSON.stringify({ token: "test" }));
    process.env.CODEX_HOME = userCodexHome;
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fs.rmSync(userCodexHome, { recursive: true, force: true });
  });

  function cleanup(invocation: ReturnType<typeof __codexTest.buildCodexInvocation>) {
    __codexTest.cleanupStderrLog(invocation.stderrLog);
    __codexTest.cleanupCodexHome(invocation.codexHome);
  }

  it("uses a unique temporary CODEX_HOME for each subscription invocation", () => {
    const first = __codexTest.buildCodexInvocation("subscription");
    const second = __codexTest.buildCodexInvocation("subscription");
    try {
      const firstEnv = first.options.env as Record<string, string>;
      const secondEnv = second.options.env as Record<string, string>;
      expect(firstEnv.CODEX_HOME).not.toBe(userCodexHome);
      expect(secondEnv.CODEX_HOME).not.toBe(userCodexHome);
      expect(firstEnv.CODEX_HOME).not.toBe(secondEnv.CODEX_HOME);
      expect(fs.existsSync(path.join(firstEnv.CODEX_HOME, "auth.json"))).toBe(true);
      expect(fs.existsSync(path.join(secondEnv.CODEX_HOME, "auth.json"))).toBe(true);
    } finally {
      cleanup(first);
      cleanup(second);
    }
  });

  it("does not forward API credentials in subscription mode", () => {
    process.env.OPENAI_API_KEY = "sk-test";
    process.env.ANTHROPIC_AUTH_TOKEN = "gw-test";
    process.env.OPENAI_BASE_URL = "https://example.test/v1";
    process.env.ANTHROPIC_BASE_URL = "https://example.test";
    process.env.NODE_OPTIONS = "--require ./preload-secrets.js";

    const invocation = __codexTest.buildCodexInvocation("subscription");
    try {
      const env = invocation.options.env as Record<string, string>;
      expect(env.OPENAI_API_KEY).toBeUndefined();
      expect(env.ANTHROPIC_AUTH_TOKEN).toBeUndefined();
      expect(env.OPENAI_BASE_URL).toBeUndefined();
      expect(env.ANTHROPIC_BASE_URL).toBeUndefined();
      expect(env.NODE_OPTIONS).toBeUndefined();
    } finally {
      cleanup(invocation);
    }
  });

  it("api mode uses API credentials and does not mirror subscription auth", () => {
    process.env.OPENAI_API_KEY = "sk-test";

    const invocation = __codexTest.buildCodexInvocation("api");
    try {
      const env = invocation.options.env as Record<string, string>;
      expect(env.OPENAI_API_KEY).toBe("sk-test");
      expect(fs.existsSync(path.join(env.CODEX_HOME, "auth.json"))).toBe(false);
    } finally {
      cleanup(invocation);
    }
  });

  it("api mode accepts AI_GATEWAY_API_KEY without forwarding Anthropic credentials", () => {
    process.env.AI_GATEWAY_API_KEY = "vck-test";
    process.env.ANTHROPIC_AUTH_TOKEN = "sk-ant-direct";

    const invocation = __codexTest.buildCodexInvocation("api");
    try {
      const env = invocation.options.env as Record<string, string>;
      expect(env.OPENAI_API_KEY).toBe("vck-test");
      expect(env.ANTHROPIC_AUTH_TOKEN).toBeUndefined();
      expect(invocation.options.apiKey).toBe("vck-test");
    } finally {
      cleanup(invocation);
    }
  });

  it("api mode rejects Anthropic-only credentials", () => {
    process.env.ANTHROPIC_AUTH_TOKEN = "sk-ant-direct";

    expect(() => __codexTest.buildCodexInvocation("api")).toThrow(/Codex API auth requested/);
  });
});
