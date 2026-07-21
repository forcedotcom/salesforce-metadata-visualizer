# Feature intake brief

Fill this in BEFORE invoking the planner. Agent output quality is bounded by this brief — be concrete. Delete the
guidance in parentheses as you go. Paste the finished brief to `viz-planner` (or attach it to the GUS work item for
an agentiq run).

---

## Work item

<!-- W-XXXXXXX if it exists; otherwise leave blank and note "no GUS item yet". -->

## Outcome (what should be true when this is done)

<!-- 1–3 sentences, from the user's POV. "A web host can request updated parsed metadata and the loaded iframe
re-renders without a full reload." NOT "add a method to X." -->

## Type of change (pick one — it routes the work)

- [ ] **core-sdk contract change** — an exported interface/type (`IVisualizationPlugin`, `IMetadataParser`,
      `IPlatformContext`, `MetadataPluginInfo`, `PluginConfig`, `WebviewMessageType`, `PluginDataResponse`). Consumed
      by the **external plugins repo** — flag as a backward-compat surface.
- [ ] **framework change** — plugin lifecycle, visualization engine, error manager (platform-agnostic).
- [ ] **visualizer-vscode-ext change** — the VS Code host/adapter (webview, modes, config store). _CommonJS package._
- [ ] **visualizer-web-adapter change** — the web/HTTP SDK (`WebVisualizationEngine`, bundle generation, asset
      inlining).
- [ ] **Host↔plugin protocol change** — a new/changed `WebviewMessageType` + handlers on both sides.
- [ ] **Repo / tooling / docs / CI.**

> Note: a **new metadata type to visualize** is NOT a change in this repo — plugins live in the external
> `@salesforce/metadata-plugins` repo. Here you plan only the framework/SDK/adapter support that plugin needs.

## Surface involved (be specific)

<!-- Which package(s)? Which interface/method/class? Name files if you know them. If a new message type: the
WebviewMessageType name, the payload shape, and which side sends vs. handles it. -->

## Constraints & invariants in play

<!-- Which invariants does this touch? e.g. "must stay platform-agnostic — no vscode/fs in framework",
"crosses a package boundary → goes through IPlatformContext", "adds a message type → both sides + preserve the
onDataUpdate forgery guard", "web-adapter concurrent path → thread invocationId". Note anything that must NOT change.
core-sdk interface changes are backward-compat-sensitive (external plugins depend on them). -->

## How we'll know it works (acceptance + tests)

<!-- Observable acceptance criteria, AND the unit tests that should exist (each package's src/__tests__/ or
alongside source). There is NO coverage threshold — name the tests that make the change provably correct: new
branches, error paths, public-contract changes. If an import boundary changes, note the architecture.test to re-run. -->

## Out of scope / non-goals

<!-- What this change explicitly does NOT do. Prevents the agent from over-building. -->

## Open questions

<!-- Anything you want the planner to resolve or flag before building. -->
