---
name: engine-e2e
description: Run or maintain the two Playwright E2E lanes under packages/e2e. (1) Web-engine seam: invoke when changing WebVisualizationEngine's public methods, the assembled-bundle bootstrap / host postMessage contract, or the harness / fixture / spec baselines. (2) VS Code lane: invoke when changing the extension's commands, menus, settings, activation, webview host or payload API, or to test a packaged VSIX (E2E_VSIX). Both stay plugin-agnostic (schema is the representative).
---

# E2E lanes (Playwright)

> **Local-only dev/test skill.** It edits test files in your worktree and runs tests; local VS Code
> runs open a real window. It never pushes, publishes or posts anything. Do not commit or push
> without an explicit human yes.

Two lanes share `packages/e2e/shared` and `test-data`:

| Lane | Run | Needs | CI job | Opens a window? |
|---|---|---|---|---|
| **Web seam** | `npm run test:e2e:web` | core-sdk, framework, web built | `web-e2e` | No (headless chromium) |
| **VS Code** | `npm run test:e2e:vscode` | core-sdk, framework, visualizer built | `vscode-e2e` | Locally yes, CI uses `xvfb-run` |

Pick by what changed: web-adapter, bundle, host postMessage contract => web lane. Extension commands,
menus, settings, activation, webview host, payload API, or a VSIX to verify => VS Code lane. A change to
core-sdk message types or `HostCommunicationUtils` touches both: run both. The VS Code lane section is
at the end of this file; the rest of this file describes the web lane.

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
the right value for the default and light themes. Two no-browser tests: the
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
error (e.g. 401/422) fails it. Runs on `pull_request_target` from the base
branch, so rule changes apply after merge. Release PRs (`release/*`) are skipped. Unit tests: `npm run test:scripts` (includes a parsed-YAML guard on `prLabeler.yml`). A harness/fixture/spec edit can
mask real contract drift, so call it out in the PR description.

# VS Code E2E lane (Playwright + Electron)

Runs the real extension in a real VS Code with the real `salesforcedx-vscode-core`.
Playwright's `_electron` drives the window; `@vscode/test-electron` only downloads VS Code and
installs extensions. Lives in `packages/e2e/vscode/` (CI job `vscode-e2e`, `vscodeE2E.yml`).
Full reference: `packages/e2e/vscode/README.md`. Read it before extending the lane.

## Run it

```bash
npm run build:core-sdk && npm run build:framework && npm run build:visualizer   # skip when E2E_VSIX is set
npm run test:e2e:vscode
npm run test:unit:vscode      # helper tests only: no VS Code, no display, no network
```

A local run opens a real VS Code window: tell the user before starting it. The lane has its own
config (`vscode/playwright.config.ts`), so `npm test`, the web lane, git hooks and a bare
`playwright test` never open VS Code. On Linux without a display use `xvfb-run -a npm run test:e2e:vscode`.
The first run downloads VS Code into `packages/e2e/.vscode-test/` (git-ignored, cached).

## Environment variables

| Env | Effect |
|---|---|
| `E2E_VSIX=/abs/path/x.vsix` | Install and test a packaged VSIX instead of the source build. With it set, the source build (and the three build commands above) is not needed |
| `E2E_VSCODE_VERSION` | Pin VS Code (`1.141.1`, `insiders`); default `stable` |
| `E2E_CORE_VERSION` | Pin `salesforcedx-vscode-core`; default latest |
| `E2E_KEEP_SESSION=1` | Keep the temp profile and workspace copy for debugging |

Set them with `export` in your shell or a small wrapper script, then run the npm command.

## Layout

```
packages/e2e/vscode/
├── playwright.config.ts       # own config; projects: vscode-helpers, vscode-setup, vscode (specs)
├── playwright.unit.config.ts  # config for unit/ (npm run test:unit:vscode)
├── setup/provision.setup.ts   # download VS Code, install core (+ VSIX)
├── helpers/                   # (+ __tests__/ for helper tests) launch, probe, workbench actions, webview-errors, diagnostics, vscode-test (fixtures)
├── probe-ext/                 # test-only extension (CommonJS .cjs files), answers JSON requests over files
├── unit/                      # harness unit tests (Playwright runner; no VS Code, no display)
└── specs/                     # activation, entry-points, errors, host-contract, live-update, payload-api, render, theme (*.e2e.ts)
```

## How it works (what to know before writing a spec)

- **Retries**: `retries: 1`, local and CI. A test that fails and then passes on retry ends green and
  the HTML report marks it flaky; read the `list` output and `playwright-report/` rather than only the exit code, and treat
  a pass-on-retry as a flake signal. `trace` and the `window` screenshot are attached per failed attempt (the retry gets its own).
- **One VS Code per worker** (`workers: 1`). After each test the auto `gate` fixture closes editors,
  clears notifications and undoes settings set through `probe.setConfig`. Files written with
  `workspace.write` are restored and files it created are removed; writes outside the workspace copy
  throw. A failed test starts a fresh worker, so broken state never leaks.
- **The extension host is out of reach of the DOM**, so use the probe extension (`probe` in specs):
  `snapshot`, `execute` (any command, also hidden ones), `config`, `edit` (a user edit, optionally
  saved) and `reset`. Do not try to read extension state any other way.
- **The webview is two frames deep**: `iframe.webview.ready` > `#active-frame`. Use `visualizerFrame(page)`.
- **Edits**: the view reads the file on disk. An unsaved edit shows a "save your file" notice; saving
  redraws only with `autoLoadVisualization` on. A test that saves gets its file rolled back.
- **Payload API** (`sf.metadata.viz.showVisualizerData` / `updateVisualizerData`) is driven through
  `probe.execute`; the payload-only plugin `flowintent` is on in the baseline settings.
- **Context menus**: macOS draws them natively, so the lane holds the menu VS Code builds and picks by
  label; Linux and Windows click the DOM `.monaco-menu`.
- **Specs loop over `PLUGIN_CASES`** from `shared/plugin-cases.ts`: a plugin added there is covered in both lanes.
- **No silent errors** (`isWebviewError`): a crash, any error from the webview's origins and any error with
  no url (code run in the page) fail the test. Workbench console noise and VS Code's own webview-shell
  race (`Found unexpected null`) are ignored. Both rules live in `helpers/webview-errors.ts`.
- **Failure evidence**: a failing test attaches `trace` and a pre-reset `window` screenshot.
- **No skipped tests** (same ESLint ban as the web lane); for a known product bug, comment the test out
  with a `TODO(bug)` note.

## When to run which lane

| Change | Web | VS Code |
|---|---|---|
| `visualizer-web-adapter` engine, bundle, asset inliner | yes | no |
| core-sdk `webviewMessageTypes`, `HostCommunicationUtils` | yes | yes |
| vibe-edit (covered by web `bundle-roundtrip.e2e.ts`; no VS Code spec) | yes | no |
| `visualizer-vscode-ext` commands, menus, settings, activation | no | yes |
| `VSCodeVisualizationEngine`, `src/visualization/webview/**` | no | yes |
| Plugins pin bump | smoke | yes (all plugin cases render) |
| Pre-release VSIX check | no | yes, with `E2E_VSIX` |
| Docs / CI only | no | no |

## CI and labels

- `vscodeE2E.yml` (job `vscode-e2e`) runs on every PR under `xvfb-run`. Optional input `vsix-artifact`
  tests a packaged VSIX; PRs (`commit.yml`) and releases both pass the Build Extension VSIX. VS Code and
  the core extension are cached (key rotates weekly). Neither lane is part of `verify` or git hooks.
- A change to `vscode/` specs, helpers, setup, unit tests or the probe `.cjs` carries `e2e:tests-changed`;
  a change to `extension.ts` / `registerCommands.ts` (command ids) carries `contract:consumer-shapes-changed`.
  Call both out in the PR description.
- When you add or change a VS Code spec, update `packages/e2e/vscode/README.md`.

## Related

- Run `npm run verify` (typecheck and unit tests) first.
- To look at the extension by hand, launch it in the VS Code Extension Development Host (F5); this lane is the automated counterpart.
