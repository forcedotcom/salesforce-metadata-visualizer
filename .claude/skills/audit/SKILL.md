---
name: audit
description: >-
  Audit a package of the Metadata Visualizer monorepo for ARCHITECTURE drift — code
  sitting in the wrong layer, host-specific logic leaking into platform-agnostic
  packages, VS Code host vs web-adapter host wiring that has diverged, boundary
  rules that no longer encode the intent in CLAUDE.md, and doc/code drift (delegated
  to update-documentation). Judgment-based; read-only except Mode A1, which edits docs
  locally (unstaged) via update-documentation after confirmation; reports candidates and
  never moves code. If several packages changed it asks which one, so it is interactive. Use when someone says "audit", "arch audit", "architecture alignment",
  "misplaced logic", "layer check", "host seam check", "vscode vs web parity",
  "package boundary check", "is this in the right package", or after a significant
  change to core-sdk / framework / visualizer-vscode-ext / visualizer-web-adapter.
  Modeled on afv-audit (salesforcedx-vscode-einstein-gpt).
---

# audit

> **Read-only, with one exception.** This skill never edits code, config, or tests. The ONLY
> thing it can change is documentation files, locally and unstaged, in Mode A1 via
> `update-documentation`. It never commits, pushes, or posts (PR/Slack/GUS) without an explicit
> human "yes". Treat it as a write operation: every side-effecting step needs explicit confirmation first.

Two modes, default **both** when invoked on a package; scope to one if the user names it
("docs drift" → A, "arch / layer / seam / boundary" → B).

- **Mode A — doc drift**: with a branch diff, delegate to the existing
  [`update-documentation`](../update-documentation/SKILL.md) skill (docs of record vs the
  branch's diff) rather than re-implementing it. The *whole-package* sweep used when no diff
  exists (see A1) is new, report-only logic in this skill, not delegation.
- **Mode B — architecture alignment**: is the *code* in the right place for this repo's
  layering? Doc and code can agree while the code still sits where a second host
  (web adapter, or VS Code) can never reuse it. This is the part no existing skill covers.

**Read-only (except A1 docs edits, see banner).** Every finding is a *candidate with a one-line rationale* — never auto-move or
rewrite code, never edit config, never commit. The user decides.

## Source of truth for the invariants

`CLAUDE.md` (layering, plugin lifecycle, host–plugin communication, conventions) and the four
`packages/*/src/__tests__/architecture.test.ts` files (the mechanical backstop). Read both first
— they may have drifted from this document; **the live files win**. An architecture wiki, if
your team keeps one (location varies per machine; ask or skip), is extra context, not required.

```
core-sdk  <-  framework  <-  visualizer-vscode-ext
                         <-  visualizer-web-adapter
plugins (external repo) are loaded dynamically by framework — never statically imported
```

## Step 0 — Resolve the target

1. Explicit argument (`core-sdk`, `framework`, `vscode-ext`, `web-adapter`, or a path) → use it.
2. Else map recent changes to packages:
   ```bash
   git fetch origin main
   git diff --name-only origin/main...HEAD
   git diff --name-only
   ```
   Group by `packages/<name>`; one package → proceed, several → list and ask which.
3. Else ask. Skip `packages/e2e` (test harness) unless named.

Refresh the mechanical baseline before judging (it tells you what is *already* enforced):

```bash
npm run test:core-sdk -- architecture
npm run test:framework -- architecture
npm run test:visualizer -- architecture
npm run test:web -- architecture
```

Anything these catch is not a finding — skip it. Findings are what they *can't* see.

**Known gap:** the suites do NOT ban `vscode` in `core-sdk`/`framework` (core-sdk bans
`fs`/`path` + plugins; framework bans plugins + `fs`; only web-adapter bans `vscode`), nor
`core-sdk → framework` or `framework → host package` imports. B1 and B6 must check these
themselves; report them as baseline gaps (see B6), not as new findings each run.

## Mode A — doc drift

**A1.** If the branch has a diff vs `origin/main` (after the `git fetch origin main` above): confirm with the user, then invoke `update-documentation` (it edits docs
locally, unstaged, and never commits — this is the one write step) and summarize what it changed. Otherwise do a read-only sweep (new logic in this skill):
for the target package compare its `README.md` and the matching `CLAUDE.md` section against
`src/index.ts` exports and the public types; report stale statements / undocumented exports as
`Stale doc` / `Undocumented export`, and offer to run `update-documentation` to fix them.

## Mode B — architecture alignment

Run each check over the target package; each is a judgment call.

### B1. Host-specific logic in a platform-agnostic package
`core-sdk` and `framework` must not import `vscode` or Node `fs`/`node:fs` (CLAUDE.md: "Platform-agnostic code must not import `vscode` or Node `fs` directly"). The tests do not ban `vscode` here, so check direct imports yourself, then look for **indirect leaks**: `process.env`
branching (heuristic only, CLAUDE.md does not forbid it), `require('fs')`-style dynamic access, VS Code concepts (`ExtensionContext`, command
ids, `salesforce.metadataVisualizer.*` setting keys) or web concepts (HTTP status codes, `Request`)
named inside `core-sdk`/`framework`. Host values must arrive through `IPlatformContext`,
`PluginConfig` or a factory option.

```bash
rg -n "from ['\"]vscode['\"]|require\(['\"](vscode|fs)['\"]\)|process\.env|salesforce\.metadataVisualizer|ExtensionContext|statusCode" packages/core-sdk/src packages/framework/src -g '!**/__tests__/**' -g '!**/__mocks__/**' -g '!**/test-helpers/**'
```

Treat the pattern list as a starting point, not a pass/fail check; only direct `vscode`/`fs` imports are hard violations.

### B2. Misfiled pure logic in a host package
Pure, host-free logic inside `visualizer-vscode-ext` or `visualizer-web-adapter` (imports neither
`vscode` nor HTTP/host APIs) that *both* hosts need, or that decides visualization behavior
(parsing/matching/plugin selection/error shaping/selection-graph handling), belongs in
`framework` (behavior) or `core-sdk` (contracts/utilities). Flag a function that (a) imports no
host API and (b) has a near-twin in the other host package or is called only through a host seam.

### B3. Host-seam parity (VS Code ↔ web adapter)
Both hosts wrap the same `VisualizationEngine`. Diff what each wires:
- VS Code: `activation/initializeFramework.ts`, `visualization/VSCodeVisualizationEngine.ts`,
  `webview/WebviewHost.ts`, `VibeEditHost.ts`
- Web: `createWebVisualizationEngine.ts`, `WebVisualizationEngine.ts`, `internal/htmlPipeline.ts`
If a listed file is missing, locate its replacement and flag the stale reference in this skill (live files win).
Check parity of: `IPlatformContext` fields supplied (fileSystem, logger, telemetry,
`reactBuildsBasePath`, `pluginSettings`), message types handled
(`REQUEST_PLUGIN_DATA`, `PLUGIN_DATA_UPDATE`, `PLUGIN_ERROR`, `RETRY_VISUALIZATION`,
`TELEMETRY_EVENT` via `relayTelemetryEvent`), per-invocation error isolation
(`invocationId`), and selectable-nodes forwarding. A capability present on one host and absent
on the other is drift — name the capability and which side lacks it (some asymmetry is
intentional, e.g. webview templates; say so when you judge it benign).

### B4. Contract surface hygiene (`core-sdk`)
- `core-sdk` is contracts/types/utilities **plus** the vibe-edit React UI. New React/CSS outside
  `sdk/hooks/vibe-edit/ui/` (or `sdk/components`) is a candidate misplacement; `react`,
  `react-dom`, `@xyflow/react` must remain **optional peer** deps, never value-imported from a
  non-UI barrel path that filesystem-only consumers load.
- Exports added to `src/index.ts` of core-sdk / framework / web-adapter are public API
  (they trigger the `contract:consumer-shapes-changed` label). Flag a new export that looks
  internal (helper, test util) or an exported type with no documented consumer.
- `sendTelemetryToHost` must stay out of the barrel; telemetry payloads carry only closed-list
  values and bounded counts (no prompt text, api names, paths, ids).

### B5. Plugin boundary
`framework` loads plugins dynamically via `getAllVisualizers()`; static imports of
`@salesforce/metadata-plugins` are allowed only in the files listed in the framework architecture
test's `excludeFiles`. Detect growth mechanically: `git diff origin/main -- packages/framework/src/__tests__/architecture.test.ts` and inspect `excludeFiles`. Flag growth of that allowlist, any plugin-id string literal
(`'schema'`, `'flexipage'`…; manual check, e.g. `rg -n "'(schema|flexipage)'" packages/framework/src packages/visualizer-*/src -g '!**/__tests__/**' -g '!**/__mocks__/**'`) hard-coded in `framework`/hosts that should come from plugin metadata,
and any host code that special-cases a plugin.

### B6. Boundary-rule intent
Re-read each `architecture.test.ts` config (and `eslint.config.js` restricted rules). Do the
suites still encode CLAUDE.md's dependency direction? Look for: a layer with **no** suite for an
edge CLAUDE.md forbids (e.g. `core-sdk` importing `framework`, `framework` importing a host
package), an `excludeFiles` allowlist entry whose file no longer needs it, and a banned-package
list missing a new host dependency. Flag — never silently widen or narrow.

**Known baseline gaps** (true today; report once as a baseline note, do not re-report every run, unless fixed or changed): no suite bans `core-sdk → framework`, `framework → visualizer-vscode-ext`, or `vscode` in `core-sdk`/`framework`.

### B7. Conventions spot-check
ESM `.js` extensions on relative imports, BSD-3 header on new sources, `"type": "module"`
(no `require`/`module.exports` in scripts). Report only violations the linter does not already catch.

## Report format

```
Audit Report: packages/framework  (base: origin/main @ <sha>)

Check                    Status     Finding
──────────────────────────────────────────────────────────────────────
A  Docs                  1 stale    README says X; code does Y   (run update-documentation)
B1 Agnostic purity       OK         —
B2 Misfiled logic        1 cand.    core/foo.ts: pure, also duplicated in web-adapter/internal/bar.ts
B3 Host-seam parity      1 gap      web adapter never handles TELEMETRY_EVENT relay
B4 Contract surface      OK         —
B5 Plugin boundary       OK         —
B6 Boundary intent       1 gap      no suite bans framework → visualizer-vscode-ext
B7 Conventions           OK         —
```

For each non-OK row give: file:line, a one-line rationale, and the suggested direction
(move to X / add suite Y / document). End with: **"Which of these should I turn into changes?"**
Apply nothing without approval; code moves go through the normal PR flow
(`raise-pr`, then `pr-review`).

## Pitfalls

| Pitfall | Fix |
|---|---|
| Re-reporting what `architecture.test.ts` already enforces | Run the architecture tests first; only report what they cannot see. |
| Duplicating `update-documentation` | Mode A delegates to it when a diff exists; never hand-edit docs here. |
| Treating every host asymmetry as a bug | Webview templates, VS Code settings, HTTP routes are legitimately host-specific; flag only behavior both hosts should share. |
| Proposing to move code into `core-sdk` by default | Behavior → `framework`; `core-sdk` stays contracts/types/utilities (+ vibe-edit UI). |
| Auto-fixing | Read-only except A1 docs via `update-documentation`; findings are candidates. |
| Auditing `packages/e2e` | Test harness, out of scope unless named. |
