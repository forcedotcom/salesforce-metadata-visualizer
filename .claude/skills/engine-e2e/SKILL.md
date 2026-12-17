---
name: engine-e2e
description: Run or maintain the web-engine Playwright seam suite under packages/e2e. Invoke when changing WebVisualizationEngine's public methods, the assembled-bundle bootstrap / host postMessage contract, or the harness / fixture / spec baselines. Stays plugin-agnostic (schema is the representative).
---

# Web-engine E2E (Playwright seam)

Exercises the real `WebVisualizationEngine` end to end: the assembled
`visualizeMetadata()` HTML bundle loaded in a **real iframe** driven through the
browser postMessage contract, plus the real parse through the host `IFileSystem`. No VS Code, no
mock host — a `node:http` harness plays the host and answers `REQUEST_PLUGIN_DATA`.

This suite is **plugin-agnostic**. It proves the seam (engine → bundle → iframe →
host relay), not any one plugin's UI. `schema` is the representative for the
JS-method and transport cases; the render round-trip loops over all five
file-based plugins only to prove the bundle boots each one.

Lives in `packages/e2e/web-adapter/` (in the private `@salesforce/metadata-visualizer-e2e`
workspace, not a dependency of any other package). Distinct from the VS Code
extension tests in `packages/e2e/vscode` (`vscodeE2E.yml`).
CI job: `web-e2e` (`.github/workflows/webE2E.yml`).

## What it does NOT do

- It does not test per-plugin render correctness — that is the plugins repo's
  `web-e2e` suite (render + payload-guard per plugin). Keep plugin selectors and
  validateData assertions there, not here.
- It does not bump the installed plugins version. The seam runs against whatever
  `@salesforce/metadata-plugins` is installed.

## Run it

```bash
npm run build:core-sdk && npm run build:framework && npm run build:web
npx playwright install --with-deps chromium   # first time
npm run test:e2e:web                           # → packages/e2e/web-adapter
npm run test:e2e:web -- --grep schema
```

The web-adapter build must run first — the harness imports the assembled bundle
from the built `@salesforce/metadata-visualizer-web`. Specs import `test` from
`helpers/engine-test.ts`: one shared `engine` per worker, and `serve()` starts a
harness on an ephemeral `127.0.0.1` port, closed after the test. There is no
shared webServer.

## Layout

```
packages/e2e/
├── README.md                 # shared: layout, test data, labels
├── package.json              # private, build = noop, scripts per suite (infra)
├── tsconfig.json             # shared (infra)
├── test-data/metadata/       # FROZEN — one sfdx workspace, a file per plugin
│   └── force-app/main/default/{objects,aiAgents,flows,permissionsets,flexipages}/…
├── shared/                   # FROZEN — shared by web + vscode lanes
│   ├── plugin-cases.ts       # FROZEN — PLUGIN_CASES, FILES, FIXTURE_ROOT
│   ├── selectors.ts          # FROZEN — drawn(), frame selectors
│   └── error-gate.ts         # FROZEN — page/console/PLUGIN_ERROR gate
├── vscode/                   # VS Code lane: helpers/, setup/, specs/, probe-ext/ (see vscode/README.md)
└── web-adapter/
    ├── README.md             # numbered list of what's tested
    ├── playwright.config.ts  # FROZEN — project `web`: testDir specs/, chromium, no webServer, CI retry/flaky policy
    ├── helpers/
    │   ├── node-file-system.ts # FROZEN — real Node IFileSystem (fs + glob)
    │   ├── engine-harness.ts   # FROZEN — createEngine + node:http harness
    │   ├── engine-test.ts      # FROZEN — test + engine (worker) / serve (test) fixtures
    │   ├── parent.html         # FROZEN — iframe host + postMessage relay
    │   └── global.d.ts         # FROZEN — Window types for the parent hooks
    └── specs/
        ├── bundle-roundtrip.e2e.ts # FROZEN — bundle in an iframe, host contract, vibe-edit, parse
        ├── engine-errors.e2e.ts    # FROZEN — failure paths, dispose, data envelope (no browser)
        └── live-edit.e2e.ts        # FROZEN — edit/break/delete a file on disk, UI follows
```

## The contract (web-adapter/helpers/parent.html)

Encodes the **parent** side of the browser postMessage contract, the same one
the browser-platform service uses in production. Do not fork it.

- The bundle's injected `__ExtensionHostPostMessage` posts to `window.parent`.
- Parent answers `REQUEST_PLUGIN_DATA` by fetching `/data` and posting
  `{ type: 'PLUGIN_DATA_RESPONSE', payload }` to the iframe. Because it posts to
  the iframe's window, `event.source === window.parent` → the bundle trusts it.
- Test hooks on the parent `window`: `__mvPost(message)` posts a host message to
  the bundle as-is (the specs post the engine's own `PLUGIN_DATA_UPDATE`).
  `__mvSent` lists every message the parent posted to the bundle, with its `targetOrigin`.
  `__mvInbox` lists every message the bundle posted to the parent. A
  `PLUGIN_ERROR` also goes to the fixture's `__mvOnPluginError` binding as it arrives.
- The data payload forwards the engine's `selectableNodes`, so vibe-edit mounts.

## What the specs assert

`bundle-roundtrip.e2e.ts` (iframe) — only what needs the real engine. For each
of the five file plugins: `getPlugin` → engine bundle → real-parse data → a
fixture label is drawn (exact text), `__ExtensionHostPostMessage` is a function in the
frame, and the bundle frame fetches nothing but its own document; only the
parent fetches `/data` (self-contained). Then the engine's
`getUpdatedParsedMetadata()` message for the unlinked `SchemaTestC__c`, posted
as-is, swaps the drawn object from A to C; the same message from a sibling frame
or the bundle itself reaches the bundle but is dropped. Every browser test fails on a page error, console error,
crash or `PLUGIN_ERROR` from any page (`allowedErrors` to opt out). In CI, a
test that passes only on retry fails the run (`failOnFlakyTests`). Loaded via `?embed=srcdoc` (`srcdoc`, sandbox
`allow-scripts` only, so `window.origin` is `'null'`), the bundle still boots,
gets data and fetches nothing, and still takes the engine's update. The test host
answers only the bundle frame (not a sibling) and replies to the page's origin
(`'*'` only for `srcdoc`). With the engine's `selectableNodes`, a selection +
prompt reaches the parent as `SUBMIT_EDIT`, by click and by Cmd/Ctrl+Enter; no
prompt or plain Enter sends nothing; 2 shift-selected fields → 2 attachments. The inlined
platform CSS resolves `--mv-canvas-bg` to
the right value for the default, light and navy-dark themes. Two no-browser tests: the
schema parse reaches a sibling object through the host `IFileSystem`, and a
malformed file returns a Parsing error. Input checks and result shapes are the
web adapter's Jest tests (`WebVisualizationEngine.test.ts`), not here.

`engine-errors.e2e.ts` (no browser) and `live-edit.e2e.ts` run on a temp copy of the
fixtures (`workspace` fixture): unknown plugin, bad files for both parse methods,
use after dispose, the update envelope of a real parse, and edit/break/delete of a
file on disk with the UI following the posted update (a failed update has no message, so no UI claim). The engine has no file watcher.

**Keep overlap with the plugins repo at zero.** The source guard is tested here
on the engine's assembled bundle (sibling and self posts). Per-plugin DOM, the
guard's core-sdk unit cases, switch-file re-render and mock-host transport edge
cases live in the plugins repo's web e2e. Add a test here only if it needs the
real engine (methods, assembled bundle, injected bootstrap, engine messages).

## Baselines — PR labels

CI (`.github/workflows/prLabeler.yml`, rules in `.github/labels.mjs`) labels any
PR that touches the e2e baselines or the consumer-facing contract:

- `contract:consumer-shapes-changed` — customer-facing contracts and exports: the
  `src/index.ts` of core-sdk, framework and web-adapter, core-sdk contracts /
  webview message types, web-adapter public types and engine, and the VS
  Code `extension.ts` / `registerCommands.ts` (command ids).
- `e2e:tests-changed` — `web-adapter/specs/`, `web-adapter/helpers/`, `vscode/` specs, helpers, setup, unit and probe, `shared/`, `test-data/`,
  `.github/labels.mjs`, `.github/scripts/__tests__/`. Manifests, configs, workflows and scripts carry no label.

It only labels and posts one sticky comment listing the files (15 per label,
then a link to the run summary). It never requests reviews or tags anyone. A
match never fails the job; transient API errors are retried, and a real API
error (e.g. 401/422) fails it. Two stages: `prLabelerTrigger.yml` (`pull_request`) uploads the PR number, then `prLabeler.yml` (`workflow_run`, from the base
branch, so rule changes apply after merge) labels from API data. Release PRs (`release/*`) are skipped. Unit tests: `npm run test:scripts` (includes parsed-YAML guards on both workflows). A harness/fixture/spec edit can
mask real contract drift, so call it out in the PR description.
