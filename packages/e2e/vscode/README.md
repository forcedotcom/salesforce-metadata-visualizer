# VS Code lane

The visualizer extension in a real VS Code, with the real `salesforcedx-vscode-core`.
Playwright's `_electron` drives the window. `@vscode/test-electron` only downloads
VS Code and installs extensions.

## Run

```
npm run compile -w salesforcedx-metadata-visualizer-vscode
npm run test:e2e:vscode
```

## CI vs local

|           | Display                                | Started by                                          |
| --------- | -------------------------------------- | --------------------------------------------------- |
| **CI**    | Virtual (`xvfb-run`). No window shows. | The `vscode-e2e` job. Nothing else needs a display. |
| **Local** | A real VS Code window opens.           | Only `npm run test:e2e:vscode`, by name.            |

The lane has its own config (`vscode/playwright.config.ts`). The web lane's config does not
list it. So `npm test`, the web lane, git hooks and a bare `playwright test` never open VS Code.
Local macOS runs may bring the window to the front while a spec runs. On Linux without a display, use
`xvfb-run -a npm run test:e2e:vscode`.

No junk is left behind. Each run uses a temp user-data dir, a temp extensions dir (a copy
of the cache) and a temp copy of the fixture workspace. VS Code is closed on teardown,
also after a failure, and a last-resort exit hook kills it if the worker dies. Only the VS Code
download and the core extension are cached, in `packages/e2e/.vscode-test/` (git-ignored).
`E2E_KEEP_SESSION=1` keeps the temp dirs for debugging.

| Env                     | Effect                                                                   |
| ----------------------- | ------------------------------------------------------------------------ |
| `E2E_VSIX=/path/x.vsix` | Install and test a packaged VSIX. Default: load the source build.        |
| `E2E_VSCODE_VERSION`    | Pin VS Code (`1.141.1`, `insiders`). Default `stable`.                   |
| `E2E_KEEP_SESSION=1`    | Keep the temp profile and workspace copy (path is under the OS tmp dir). |

## How it works

```
vscode/
├── setup/provision.setup.ts   # project "vscode-setup": download VS Code, install core (+ VSIX)
├── helpers/
│   ├── provision.ts           # download + install
│   ├── launch.ts              # _electron.launch, throwaway profile, baseline settings
│   ├── probe.ts               # test side of the probe extension
│   ├── workbench.ts           # user actions: title button, palette, context menus, frames
│   └── vscode-test.ts         # the specs' `test`: session, page, probe, workspace, gate
├── probe-ext/                 # test-only extension (plain CJS), answers JSON requests over files
└── specs/                     # *.e2e.ts
```

- **One VS Code per worker.** `workers: 1`. After each test the auto `gate` fixture closes
  all editors, clears notifications, and undoes settings set through `probe.setConfig`.
  Files written with `workspace.write` are restored. A failed test makes Playwright start a
  fresh worker, so a broken state never leaks.
- **The webview is two frames deep.** `iframe.webview.ready` > `#active-frame`. Use `visualizerFrame(page)`.
- **The extension host is out of reach of the DOM.** The probe extension answers
  `snapshot`, `execute` (any command, also hidden ones, `uri()` args become `vscode.Uri`),
  `config`, `edit` (a user edit in the editor, optionally saved) and `reset`.
  `reset` also makes the extension forget its last auto-loaded file, so auto-load tests do not leak.
- **Edits.** The view reads the file on disk. An unsaved edit shows a "save your file" notice.
  Saving redraws the view only with `autoLoadVisualization` on. A test that saves gets its file rolled back.
- **The payload API** (`sf.metadata.viz.showVisualizerData` / `updateVisualizerData`) is driven through
  `probe.execute`. The payload-only plugin `flowintent` is switched on in the baseline settings.
- **Context menus.** macOS draws them natively (not in the DOM). There the lane holds the menu VS Code builds and picks the item by label. Linux and Windows click the DOM menu (`.monaco-menu`).
- **No silent errors.** Same gate as the web lane, but only webview errors count.
  The workbench logs plenty of its own noise.
- Specs loop over `PLUGIN_CASES` from `../shared/plugin-cases.ts`. A plugin added there is covered in both lanes.
