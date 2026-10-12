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

Lives in `packages/e2e/playwright/` (in the private `@salesforce/metadata-visualizer-e2e`
workspace, not a dependency of any other package). Distinct from the VS Code
extension automation in `packages/visualizer-vscode-ext` (`e2eTests.yml`).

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
npm run test:e2e:web                           # → packages/e2e/playwright
npm run test:e2e:web -- --grep schema
```

The web-adapter build must run first — the harness imports the assembled bundle
from the built `@salesforce/metadata-visualizer-web`. Each spec starts its own
harness on an ephemeral `127.0.0.1` port; there is no shared webServer.

## Layout

```
packages/e2e/
├── README.md                 # shared: layout, test data, labels
├── package.json              # private, build = noop, scripts per suite (infra)
├── tsconfig.json             # shared (infra)
├── test-data/metadata/       # FROZEN — one sfdx workspace, a file per plugin
│   └── force-app/main/default/{objects,aiAgents,flows,permissionsets,flexipages}/…
├── vscode/                   # planned VS Code suite
└── playwright/
    ├── README.md             # numbered list of what's tested
    ├── playwright.config.ts  # testDir specs/, chromium, no webServer (infra)
    ├── helpers/
    │   ├── node-file-system.ts # FROZEN — real Node IFileSystem (fs + glob)
    │   ├── engine-harness.ts   # FROZEN — createEngine + node:http harness
    │   ├── parent.html         # FROZEN — iframe host + postMessage relay
    │   └── global.d.ts         # FROZEN — Window types for the parent hooks
    └── specs/
        └── bundle-roundtrip.e2e.ts # FROZEN — the whole suite
```

## The contract (playwright/helpers/parent.html)

Encodes the **parent** side of the browser postMessage contract, the same one
the browser-platform service uses in production. Do not fork it.

- The bundle's injected `__ExtensionHostPostMessage` posts to `window.parent`.
- Parent answers `REQUEST_PLUGIN_DATA` by fetching `/data` and posting
  `{ type: 'PLUGIN_DATA_RESPONSE', payload }` to the iframe. Because it posts to
  the iframe's window, `event.source === window.parent` → the bundle trusts it.
- Test hooks on the parent `window`: `__mvPost(message)` posts a host message to
  the bundle as-is (the specs post the engine's own `PLUGIN_DATA_UPDATE`).
  `__mvInbox` lists every message the bundle posted to the parent.
- The data payload forwards the engine's `selectableNodes`, so vibe-edit mounts.

## What the specs assert

`bundle-roundtrip.e2e.ts` (iframe) — only what needs the real engine. For each
of the five file plugins: `getPlugin` → engine bundle → real-parse data → `#root`
renders, no `.error-message`, `__ExtensionHostPostMessage` is a function in the
frame, no "Not running inside a frame", and the frame fetches nothing beyond
`/`, `/bundle`, `/data` (self-contained). Then the engine's
`getUpdatedParsedMetadata()` message, posted as-is, changes the render and
carries the new source. With the engine's `selectableNodes`, a selection +
prompt reaches the parent as `SUBMIT_EDIT`; no prompt keeps submit off and sends
nothing; 2 shift-selected fields → 2 attachments. The inlined
platform CSS resolves `--mv-canvas-bg` to
the right value for the default and light themes. Two no-browser tests: the
schema parse reaches a sibling object through the host `IFileSystem`, and a
malformed file returns a Parsing error. Input checks and result shapes are the
web adapter's Jest tests (`WebVisualizationEngine.test.ts`), not here.

**Keep overlap with the plugins repo at zero.** Per-plugin DOM, the core-sdk
trust guard, switch-file re-render and mock-host transport edge
cases live in the plugins repo's web e2e. Add a test here only if it needs the
real engine (methods, assembled bundle, injected bootstrap, engine messages).

## Baselines — PR labels

CI (`.github/workflows/prLabeler.yml`, rules in `.github/labels.mjs`) labels any
PR that touches the e2e baselines or the consumer-facing contract:

- `contract:consumer-shapes-changed` — core-sdk contracts / webview message types,
  web-adapter public types.
- `e2e:tests-changed` — `helpers/`, `specs/`, playwright config.

It only labels and posts one sticky comment listing the files. It never fails,
never requests reviews and never tags anyone. A harness/fixture/spec edit can
mask real contract drift, so call it out in the PR description.
