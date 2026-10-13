# Web-engine e2e (Playwright)

Tests the real `WebVisualizationEngine` end to end:

- the `visualizeMetadata()` HTML bundle loaded in a **real iframe**, driven
  through the browser postMessage contract;
- the real parser reading the project through the host `IFileSystem`.

Input checks and result shapes are Jest unit tests in the web adapter
(`WebVisualizationEngine.test.ts`), not here.

There is no VS Code and no mock host. A `node:http` harness plays the host and
answers `REQUEST_PLUGIN_DATA`.

The suite is **plugin-agnostic**. It proves the seam (engine → bundle → iframe →
host relay), not any plugin's UI. The boot tests loop over all five file plugins
only to prove the engine bundle boots each one. `schema` is the live-update representative.

**Only tests that need the real engine live here.** Per-plugin DOM, the core-sdk
trust guard and mock-host transport cases are the plugins repo's web e2e. Don't
duplicate them.

Shared test data and labels: [../README.md](../README.md).

## Run

```bash
npm run build:core-sdk && npm run build:framework && npm run build:web
npx playwright install --with-deps chromium   # first time only
npm run test:e2e:web                           # whole suite
npm run test:e2e:web -- --grep schema          # filter by title
```

The builds must run first. The harness imports the built
`@salesforce/metadata-visualizer-web`. Tests share one engine per worker. Each
test starts its own harness on a free `127.0.0.1` port, closed after the test.
There is no shared web server.

Reports go to `playwright/playwright-report/` and `playwright/test-results/` (git-ignored).

CI: `.github/workflows/engineE2E.yml` runs the suite on every PR. It is CI-only:
not part of `npm run verify` or the git hooks.

## Layout

```
playwright/
├── README.md
├── playwright.config.ts        # testDir specs/, chromium, no webServer
├── helpers/
│   ├── engine-harness.ts       # createEngine() on ../test-data + node:http host
│   ├── engine-test.ts          # test with engine (per worker) + serve (per test)
│   ├── node-file-system.ts     # real Node IFileSystem (fs + glob)
│   ├── parent.html             # iframe host + postMessage relay
│   └── global.d.ts             # window types for the parent hooks
└── specs/
    └── bundle-roundtrip.e2e.ts # the whole suite
```

`helpers/` and `specs/` are baselines. Edits get the `e2e:tests-changed` label.

## How the round trip works

`helpers/parent.html` is the parent page. It plays the host side of the
contract, the same way the browser-platform service does in production.

1. The harness serves `parent.html`. It loads the bundle in `<iframe id="plugin">`:
   by URL, same origin, by default; inline via `srcdoc` with an opaque origin for `?embed=srcdoc`.
2. The bundle's `__ExtensionHostPostMessage` posts `REQUEST_PLUGIN_DATA` to `window.parent`.
3. The parent fetches `/data` from the harness and posts `PLUGIN_DATA_RESPONSE` back.
   It comes from the parent, so `event.source === window.parent`, and the bundle trusts it.

Test hooks on the parent window:

- `__mvPost(message)` posts a host message to the bundle as-is.
- `__mvInbox` lists every message the bundle posted to the parent (e.g. `SUBMIT_EDIT`).

Data is a real parse of `../test-data`. The live-update test posts the engine's
`getUpdatedParsedMetadata()` message for `SchemaTestB__c` into a bundle showing
`SchemaTestA__c`, so the render visibly changes.

## What's tested

All in `specs/bundle-roundtrip.e2e.ts`.

1. Each of the five file plugins boots: `getPlugin` → bundle → data → `#root`
   renders, bridge is a function, no frame-guard error, no extra requests.
2. The engine's update message, posted as-is, swaps the view from A to B.
3. Embedded via `srcdoc` with an opaque origin (no `allow-same-origin`), the
   bundle still boots and gets data.
4. Vibe-edit: select a field + prompt → one `SUBMIT_EDIT` to the parent, with
   the trimmed prompt and the field as the attachment. No prompt (or only
   spaces) keeps submit off and sends nothing. Plain Enter sends nothing.
   Sends by button click and by Cmd/Ctrl+Enter.
5. Vibe-edit: 2 selected fields → 2 attachments.
6. Inlined platform CSS resolves `--mv-canvas-bg` for the default and light themes.
7. Schema parse reads a sibling object through the host `IFileSystem` (no browser).
8. Malformed file → structured Parsing error, no throw (no browser).

### Known gaps

- Boot tests don't check per-plugin DOM. That's the plugins repo.
- Empty file parse isn't tested.
- Live update uses a second file. No file is edited on disk.
- The data envelope is built by the harness, so its shape isn't an engine check.

## Adding a test

1. Add it to `specs/bundle-roundtrip.e2e.ts`. Only add it if it needs the real
   engine; input checks belong in the web adapter's Jest tests.
2. Use `../test-data` files. If you add one, read the test-data rules in [../README.md](../README.md).
3. Add it to the list above.

## Not in scope

These are the plugins repo's web e2e. Don't add them here.

- Per-plugin render correctness (selectors, node counts).
- The core-sdk trust guard (self-post, sibling frame) and switch-file re-render.
- Mock-host transport edge cases (timeouts, replay, bursts, bad envelopes).

No web-adapter feature yet, so nothing to test here: `pluginSettings` (plugin
on/off), payload sources (`kind: 'payload'`), `renderId`.
VS Code host checks go in `../vscode/` (planned).

- Bumping the plugins version. The suite runs against the installed
  `@salesforce/metadata-plugins`.
