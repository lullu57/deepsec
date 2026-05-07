# Configuration reference

deepsec reads `deepsec.config.{ts,mjs,js,cjs}` from the current working
directory, walking up. The CLI inherits whatever the file declares.

```ts
import { defineConfig } from "deepsec/config";
import myPlugin from "@my-org/deepsec-plugin-foo";

export default defineConfig({
  projects: [
    { id: "my-app", root: "../my-app" },
    { id: "service", root: "../service" },
  ],
  plugins: [myPlugin()],
});
```

For a worked plugin example, see
[`samples/webapp/deepsec.config.ts`](../samples/webapp/deepsec.config.ts).

## Top-level fields

| Field | Type | Purpose |
|---|---|---|
| `projects` | `ProjectDeclaration[]` | The codebases deepsec knows about. |
| `plugins` | `DeepsecPlugin[]` | Loaded in order; later plugins override single-slot capabilities. |
| `defaultAgent` | `string` | Default `--agent` value (`codex` or `claude`). See [models.md](models.md). |
| `defaultCodexAuth` | `"auto" \| "subscription" \| "api"` | Default Codex credential source. `auto` preserves API/gateway-first behavior, `subscription` forces local `codex login` auth, and `api` never uses local ChatGPT auth. |
| `dataDir` | `string` | Override the `data/` directory. Defaults to `./data`. |

## ProjectDeclaration

| Field | Type | Required | Purpose |
|---|---|---|---|
| `id` | `string` | yes | Used as `--project-id` and the data directory name (`data/<id>/`). |
| `root` | `string` | yes | Absolute or relative path to the codebase. |

Some older type definitions also accept `githubUrl`, `infoMarkdown`,
`promptAppend`, and `priorityPaths` on the project declaration. The CLI
does not consume those declaration fields today. Use the generated
`data/<id>/project.json`, `INFO.md`, and `config.json` files below for
runtime project metadata.

## INFO.md

deepsec looks for `data/<id>/INFO.md` and injects its contents into the
prompt for `process`, `triage`, and `revalidate`. A few hundred words of
repo context (what the codebase does, the auth shape, the threat model,
known false-positive sources) is the right length. See
[getting-started.md](getting-started.md) for a coding-agent prompt that
writes a good INFO.md.

## Matcher filtering

Use the scan CLI flag to bound the matcher set for a run:

```bash
pnpm deepsec scan --matchers sql-injection,auth-bypass
```

Config-level matcher filtering is not currently consumed by the CLI.

## Plugin order

Plugins are evaluated in array order:

```ts
plugins: [genericPlugin(), orgPlugin()]
```

For `matchers`, `notifiers`, `agents`: additive — both plugins'
contributions are registered.

For `ownership`, `people`, `executor`: last-write-wins — `orgPlugin()`'s
provider replaces `genericPlugin()`'s.

## Per-project config files

Some legacy fields still live in `data/<id>/config.json`:

```json
{
  "priorityPaths": ["app/api/", "lib/"],
  "promptAppend": "Pay extra attention to the booking flow.",
  "ignorePaths": ["**/legacy/**"]
}
```

This is read by `scan` and by the AI agents. It overrides the same fields
on the default runtime behavior.

## Environment variables

deepsec reads these from `.env.local` (loaded automatically by the CLI) or
from the process environment.

### Required

You need either the one-line shortcut **or** an explicit token for the
backend you're using.

| Var | Used by | Purpose |
|---|---|---|
| `AI_GATEWAY_API_KEY` | all AI commands | Shortcut. Expands at CLI startup into `ANTHROPIC_AUTH_TOKEN` / `OPENAI_API_KEY` / `ANTHROPIC_BASE_URL` / `OPENAI_BASE_URL` — one key covers both Claude and Codex through Vercel AI Gateway. Any of those four vars set explicitly takes precedence. Falls back to `VERCEL_OIDC_TOKEN` (from `vercel env pull`) when unset, so users already authenticated for Sandbox don't need a separate gateway key. |
| `ANTHROPIC_AUTH_TOKEN` | `process`, `revalidate`, `triage` (Claude backend) | API token for the Claude Agent SDK. AI Gateway-issued or Anthropic-issued. Set this if you don't use `AI_GATEWAY_API_KEY`. |
| `ANTHROPIC_BASE_URL` | same | Default (when `AI_GATEWAY_API_KEY` is set): `https://ai-gateway.vercel.sh`. Set to `https://api.anthropic.com` for direct Anthropic. |

### Optional

| Var | Used by | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | `--agent codex` | Codex SDK token. Unset is fine if `AI_GATEWAY_API_KEY` is set or if `--codex-auth subscription` uses local `codex login` auth. |
| `OPENAI_BASE_URL` | `--agent codex` | Default (when `AI_GATEWAY_API_KEY` is set): `https://ai-gateway.vercel.sh/v1`. |
| `DEEPSEC_CODEX_AUTH` | `--agent codex` | Codex auth mode: `auto`, `subscription`, or `api`. CLI `--codex-auth` wins over this value; this value wins over `defaultCodexAuth`. |
| `DEEPSEC_AGENT_DEBUG` | both backends | Set to `1` to enable verbose agent logging. |
| `DEEPSEC_DATA_ROOT` | core | Override the data directory location. Equivalent to `dataDir` in config. |

### Codex auth modes

Use `--codex-auth subscription` when you specifically want local ChatGPT
/ Codex subscription usage instead of API or gateway billing:

```bash
codex login
pnpm deepsec process --agent codex --codex-auth subscription --limit 10 --concurrency 2
```

This mode requires file-backed Codex credentials at `CODEX_HOME/auth.json`
or `~/.codex/auth.json`. It mirrors only that file into per-batch
temporary `CODEX_HOME` directories so concurrent Codex instances do not
share session state. It is local-only; `deepsec sandbox ...` must use
`--codex-auth api` with `AI_GATEWAY_API_KEY` / `OPENAI_API_KEY`.

### Plugin-specific

Each plugin documents its own env vars in its README.

## Project-config gating example

For a monorepo where most projects shouldn't get an organization plugin:

```ts
const projectId = process.argv[process.argv.indexOf("--project-id") + 1];
const isInternal = projectId?.startsWith("internal-") ?? false;

export default defineConfig({
  projects: [
    { id: "internal-api", root: "../api" },
    { id: "open-source-app", root: "../app" },
  ],
  plugins: isInternal ? [orgPlugin()] : [],
});
```

The config file is real TypeScript. Any logic at module-load time works.
