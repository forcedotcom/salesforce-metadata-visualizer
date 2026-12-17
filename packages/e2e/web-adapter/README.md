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

**Only tests that need the real engine live here.** The source guard is tested
here on the engine's assembled bundle (test 3). Per-plugin DOM, the guard's
core-sdk unit cases and mock-host transport cases are the plugins repo's web
e2e. Don't duplicate those.

Shared test data and labels: [../README.md](../README.md).

## Run

```bash
npm run build:core-sdk && npm run build:framework && npm run build:web
npx playwright install --with-deps chromium   # first time only
npm run test:e2e:web                           # whole web suite (project: web)
npm run test:e2e:web -- --grep schema          # filter by title
```

The builds must run first. The harness imports the built
`@salesforce/metadata-visualizer-web`. Tests share one engine per worker. Each
test starts its own harness on a free `127.0.0.1` port, closed after the test.
There is no shared web server.

Reports go to `web-adapter/playwright-report/` and `web-adapter/test-results/` (git-ignored).

CI: `.github/workflows/webE2E.yml` (job `web-e2e`) runs the suite on every PR. It is CI-only:
not part of `npm run verify` or the git hooks.

No skipped tests. ESLint bans `skip`, `fixme`, `fail`, `only` and an early
`return` in a `test()` body. For a known product bug, comment the test out with
a `TODO(bug)` note saying what is wrong and what to assert after the fix.

## Layout

```
web-adapter/
├── README.md
├── playwright.config.ts        # project `web`: testDir specs/, chromium, no webServer
├── helpers/
│   ├── engine-harness.ts       # createEngine() on ../test-data + node:http host
│   ├── engine-test.ts          # test with engine (per worker) + serve (per test)
│   ├── node-file-system.ts     # real Node IFileSystem (fs + glob)
│   ├── parent.html             # iframe host + postMessage relay
│   └── global.d.ts             # window types for the parent hooks
└── specs/
    ├── bundle-roundtrip.e2e.ts # bundle in an iframe, host contract, vibe-edit, parse
    ├── engine-errors.e2e.ts    # failure paths, dispose, the data envelope (no browser)
    ├── list-plugins.e2e.ts     # getAllVisualizablePlugins, listed id boots in the iframe
    └── live-edit.e2e.ts        # edit, break, delete a file on disk, UI follows
```

`helpers/`, `specs/`, `../shared/` and `../test-data/` are baselines. Edits get the `e2e:tests-changed` label.

## How the round trip works

`helpers/parent.html` is the parent page. It plays the host side of the
contract, the same way the browser-platform service does in production.

1. The harness serves `parent.html`. It loads the bundle in `<iframe id="plugin">`:
   by URL, same origin, by default; inline via `srcdoc` with an opaque origin for `?embed=srcdoc`.
2. The bundle's `__ExtensionHostPostMessage` posts `REQUEST_PLUGIN_DATA` to `window.parent`.
3. The parent fetches `/data` from the harness and posts `PLUGIN_DATA_RESPONSE` back.
   It comes from the parent, so `event.source === window.parent`, and the bundle trusts it.
   Like a real host, the parent answers only the bundle frame and posts to its origin
   (`'*'` only for `srcdoc`, whose origin is opaque).

Test hooks on the parent window:

- `__mvPost(message)` posts a host message to the bundle as-is.
- `__mvSent` lists every message the parent posted to the bundle, with the `targetOrigin` used.
- `__mvInbox` lists every message the bundle posted to the parent (e.g. `SUBMIT_EDIT`).
  A `PLUGIN_ERROR` is also passed straight to the test fixture (an exposed binding),
  so it counts even if the page closes or crashes later.

Data is a real parse of `../test-data`. The live-update test posts the engine's
`getUpdatedParsedMetadata()` message for `SchemaTestC__c` into a bundle showing
`SchemaTestA__c`. C isn't linked to A, so the drawn objects change: C shows, A goes.

## What's tested

Items 1 to 11 are in `specs/bundle-roundtrip.e2e.ts`, 12 to 16 and 20 in
`specs/engine-errors.e2e.ts`, 17 to 19 in `specs/live-edit.e2e.ts` and 21 to 23 in
`specs/list-plugins.e2e.ts`.
The last two files run on a temp copy of `../test-data` (`workspace` fixture in
`helpers/engine-test.ts`), so a test can edit files.

Every browser test also fails on a page error, console error, crash or
`PLUGIN_ERROR` from any page it opens (`context` fixture in `helpers/engine-test.ts`;
a test can allow known errors with `test.use({ allowedErrors: [...] })`).
In CI a failed test is retried once for its trace, and a test that passes only on
retry still fails the run (`failOnFlakyTests`).

1. Each of the five file plugins boots: `getPlugin` → bundle → data → a label
   from its fixture is drawn (exact text), bridge is a function, no extra requests.
2. The engine's update message, posted as-is, swaps the drawn object from A to C.
3. The same update from a sibling frame or from the bundle itself reaches the
   bundle (it logs the sender) but is dropped; from the parent it lands.
4. Embedded via `srcdoc` with an opaque origin (no `allow-same-origin`), the
   bundle still boots, gets data and fetches nothing. The engine's update
   message, posted with `'*'`, re-renders it too.
5. The test host (`parent.html`) acts like a real host: it answers a data
   request from the bundle frame but not from a sibling frame, and replies to
   the page's own origin for the URL embed and `'*'` for `srcdoc`.
6. Vibe-edit: select a field + prompt → one `SUBMIT_EDIT` to the parent, with
   the trimmed prompt and the field as the attachment. No prompt (or only
   spaces) keeps submit off and sends nothing. Plain Enter sends nothing.
   Sends by button click and by Cmd/Ctrl+Enter.
7. Vibe-edit: 2 selected fields → 2 attachments.
8. Inlined platform CSS resolves `--mv-canvas-bg` for the default, light and navy-dark themes.
9. Schema parse reads a sibling object through the host `IFileSystem` (no browser).
10. Malformed file → structured Parsing error, no throw (no browser).
11. The error check itself catches a PLUGIN_ERROR, a console error and an
    uncaught page error (which the bundle also reports as a PLUGIN_ERROR). Each
    self-test lists its error in `expectedErrors`, so it fails if that error is
    missed or any other one shows up. An `allowedErrors` match passes.
12. Unknown plugin id: `visualizeMetadata` returns a `Configuration` error and no
    bundle; the engine still builds a valid plugin afterwards.
13. `getParsedMetadata` on a missing file (flow, agent, permission set, flexipage),
    an unparseable file and a file no plugin handles: a structured error, no
    throw. A good file parses afterwards.
14. `getUpdatedParsedMetadata` on the same bad files: the error and no message.
    A good file updates afterwards, and a failure does not use up a `fileId`.
15. After `dispose()` all three async methods reject with a `disposed` error (none
    hangs); a second `dispose()` is safe. The one exception to the error-first
    contract, documented in `CLAUDE.md` and the web adapter README.
16. The update message from a real parse of each of the five plugins has `data`,
    `context` (`kind`, `filePath`, `fileName`), `fileId` and non-empty
    `selectableNodes`. The `fileId` counts up per file.
17. An edit on disk that adds a node (a lookup from A to C) draws C after the
    update is posted; removing it takes C away again. The initial envelope is the
    engine's own, so the fileIds run @1, @2, @3 with no repeat.
18. An edit that breaks the flexipage: the engine reports a `Parsing` error and has
    no message; the fix re-renders.
19. A delete (`Dependency` error, no message), then a re-create re-renders.
20. The temp workspace refuses to write or delete outside its copy.
21. `getAllVisualizablePlugins(engine)` lists the five file plugins, each with a
    display name and file patterns; the `schema` id from the list builds a bundle
    that boots in the iframe and draws a fixture label. This also proves the
    bundled root resolves (`resolveBundledRoot`, from `import.meta.url`) in real ESM.
22. The same through `getAllVisualizablePlugins({ fileSystem })`: same ids, and the
    listed `schema` boots in the iframe.
23. A missing argument, or `opts` without `fileSystem`, throws synchronously (no browser).

### Known gaps

- What the UI does after a failed update isn't tested: the host has no message to
  post, and the contract doesn't say what it should send instead.
- The engine has no file watcher: the host calls `getUpdatedParsedMetadata` itself,
  so "one update per save" is the host's to test.
- A missing or broken schema file is not an error: the schema plugin scans the
  objects folder. Break/delete cases use the flexipage.

- The v2 host-controlled vibe-edit bridge (`MV_READY`, `MV_SET_EDIT_STATE`,
  `MV_GET_SELECTION_SNAPSHOT`, `MV_SELECTION_CHANGED`, `MV_RESTORE_SELECTION`) has
  no case in `bundle-roundtrip.e2e.ts` yet. That spec loads the published
  `@salesforce/metadata-plugins` bundle, and the published release (1.13.0) was
  built before the bridge existed, so it never sends `MV_READY` and a test would
  wait on a message that cannot arrive. The kernel and handler are covered by unit
  tests (`hostCommandHandler.test.ts`, `vibeEditKernel.protocol.test.ts`).
  TODO: once a plugins release built against this core-sdk is published, add a
  bundle case that waits for `MV_READY`, claims the session with
  `MV_SET_EDIT_STATE`, and asserts an `MV_SELECTION_CHANGED` after a selection.
- Boot tests don't check per-plugin DOM. That's the plugins repo.
- Empty file parse isn't tested.
- Outside `live-edit`, the first `PLUGIN_DATA_RESPONSE` envelope is built by the harness.
  The engine's own envelope is checked on the update message (16).

## Adding a test

1. Add it to the spec that fits (`specs/*.e2e.ts`). Only add it if it needs the real
   engine; input checks belong in the web adapter's Jest tests.
2. Per-plugin cases, shared selectors and the error gate live in `../shared/`, shared with the VS Code lane. Add a plugin there once.
3. Use `../test-data` files. If you add one, read the test-data rules in [../README.md](../README.md).
4. Add it to the list above.

## Not in scope

These are the plugins repo's web e2e. Don't add them here.

- Per-plugin render correctness (selectors, node counts).
- The guard's core-sdk unit cases, and switch-file re-render. (The guard on the
  assembled bundle is test 3 here.)
- Mock-host transport edge cases (timeouts, replay, bursts, bad envelopes).

Also out of scope:

- Bumping the plugins version. The suite runs against the installed
  `@salesforce/metadata-plugins`.
- VS Code host checks. They go in `../vscode/`.

No web-adapter feature yet, so nothing to test here: `pluginSettings` (plugin
on/off), payload sources (`kind: 'payload'`), `renderId`.
