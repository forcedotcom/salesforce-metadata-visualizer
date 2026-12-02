---
name: dev-host
description: >-
  Launch the Metadata Visualizer VS Code extension in an Extension Development Host
  (the F5 "Run Extension" flow, driven from the CLI) from a chosen visualizer worktree,
  optionally loading a chosen plugins worktree and, optionally, the Agentforce Vibes
  extension, with an SFDX project open so metadata files render immediately. Enforces
  the order link -> build plugin -> recompile extension -> launch so the plugin UI you
  see is the one you built. Use when someone says "run the visualizer", "launch the
  extension", "spin up the dev host", "test plugin X in the visualizer", "open
  dreamhouse in the visualizer", "F5 from the CLI", "run it with vibes", or "test the
  vibe-edit auto-submit end to end". Not for building a VSIX (use vsix, when merged) and not for
  automated tests (use engine-e2e).
---

# dev-host

Given a visualizer worktree (and optionally a plugins worktree and a Vibes worktree),
produce a running Extension Development Host you can click through. It replaces two
hand-written procedures: running the visualizer with a plugin worktree, and running it
together with Agentforce Vibes for the vibe-edit auto-submit handoff.

## Safety posture

> **Local-only.** This skill launches local processes (builds, a VS Code window) and may
> write under a temp user-data dir and build outputs (`dist/`). It never pushes, publishes
> or posts anything. Any step that kills a process, or modifies files outside this
> worktree or a temp dir (for example another worktree's `node_modules`), needs an
> explicit human yes first. It never kills processes on its own: to relaunch, ask the user
> to close the dev-host window.

- It opens a real VS Code window and writes only into git-ignored locations
  (`node_modules` symlinks, `dist/`). It never commits, pushes or edits source files.
- Never commit a `node_modules` symlink or a `.npm-backup` directory; do not `git add -f` them.
- Prefer bare, absolute-path commands (`npm --prefix <dir>`, `git -C <dir>`) over
  `cd`-compound or env-prefixed ones, which can re-prompt for permission. Shell variables
  do not survive between tool calls, so re-declare them or inline the paths.
- Never `rm -rf` a link site: move a real package aside once, then `ln -sfn`.
- Never push the Vibes repo. It belongs to another team; a change there is a PR from a
  fork and needs explicit approval.

## The trap this exists to prevent

The extension does not read plugin UIs from the plugins symlink at runtime. At **compile**
time, webpack copies the plugin's `dist/plugins/<id>/ui/` into the **extension's own**
`dist/plugins/`, and the running extension serves the UI from there.

So after you point the symlink at a plugin worktree, or edit plugin UI, the extension keeps
showing the OLD UI until you (1) build the plugin and (2) recompile the extension.
The plugin's JS half (`getAllVisualizers()`) is required through the symlink at runtime and
updates on a swap; the UI half does not. That split is why "I swapped the plugin and the
screen looks wrong" happens.

**Order is the whole point:** link, build plugin, compile extension, launch.

## Inputs (confirm before running; worktrees come and go)

| Input | Default | Meaning |
|---|---|---|
| Visualizer worktree | the checkout you were invoked from | Holds `packages/visualizer-vscode-ext`. List: `git -C <repo> worktree list` |
| Plugins worktree | none (use the published plugins already in `node_modules`) | A `salesforce-metadata-plugins` checkout to test unreleased plugin changes |
| SFDX project | a sample project the user names (for example `dreamhouse-lwc`) | Folder opened in the dev host; ask if you cannot find one |
| `--with-vibes <worktree>` | off | A Vibes checkout that carries the `agentforce.internal.submitPrompt` command |

If the user names only a plugin ("run the agent plugin"), pick the visualizer worktree whose
`node_modules/@salesforce/metadata-core-sdk` that plugin is already linked to, and say which
one you chose.

## Step 1: Link the plugins worktree (only when one is given)

```bash
SITE=<visualizer>/node_modules/@salesforce/metadata-plugins
# move a REAL package aside once (skip if it is already a symlink or a backup exists)
[ -e "$SITE" ] && [ ! -L "$SITE" ] && [ ! -e "$SITE.npm-backup" ] && mv "$SITE" "$SITE.npm-backup"
ln -sfn <plugins-worktree> "$SITE"
readlink "$SITE"      # must print the chosen plugins worktree
```

Check both sides share the **same** core-sdk, or the plugin typechecks against one SDK and
the extension bundles another:

```bash
readlink <visualizer>/node_modules/@salesforce/metadata-core-sdk
readlink <plugins-worktree>/node_modules/@salesforce/metadata-core-sdk
```

If the plugin is not linked to this monorepo's core-sdk, link it first (move aside, then
`ln -sfn <visualizer>/packages/core-sdk <plugin>/node_modules/@salesforce/metadata-core-sdk`).
That edits the plugins worktree, which is outside the visualizer worktree: get an explicit
human yes first.
**Never run `npm install` in the visualizer after linking:** install reverts the symlink.

## Step 2: Build, in dependency order

Build only what changed, but always in this order:

```bash
npm --prefix <visualizer> run build:core-sdk        # if core-sdk changed, or a plugin needs a fresh SDK
npm --prefix <plugins-worktree> run build           # plugin dist: tsc + React UIs
npm --prefix <visualizer> run build:framework       # if framework changed
```

If core-sdk was edited, use `verify` (when merged) first so the checks run against a fresh dist.

## Step 3: Compile the extension (this re-runs the plugin-dist copy)

```bash
npm --prefix <visualizer>/packages/visualizer-vscode-ext run compile
ls <visualizer>/packages/visualizer-vscode-ext/dist/plugins/      # expect the plugin ids
```

This is the step people skip. F5 in VS Code runs a `preLaunchTask` (`npm: watch:visualizer-vscode-ext`
in `.vscode/tasks.json`) that, despite its label, runs a one-time `compile`; a CLI launch
skips that task, so you must run this step yourself. (`npm --prefix <visualizer> run build:visualizer`
builds the extension workspace too and is equivalent.) For the Vibes handoff, check the
auto-submit wiring is in the bundle (this string is the debug log in
`src/adapters/AgentBridge.ts`; it proves the wiring is compiled in, not that it works at runtime):

```bash
rg -c "Delivered edit via agentforce\.internal\.submitPrompt" <visualizer>/packages/visualizer-vscode-ext/dist/extension.cjs
```

## Step 4 (only with `--with-vibes`): ensure the Vibes extension is bundled

The Vibes bundle is large and self-contained. If `<vibes>/packages/extension/dist/extension.js`
exists and contains the command, skip rebuilding:

```bash
rg -c "agentforce\.internal\.submitPrompt|chat:submitPrompt" <vibes>/packages/extension/dist/extension.js
```

If it needs a rebuild (`pnpm -C <vibes> install`, then `pnpm -C <vibes> bundle`), note that it
needs pnpm and a GitHub token with package access for `@forcedotcom` packages. Some Vibes
builds also need native modules staged into the bundle by hand; the exact fixup depends on
the Vibes checkout, so follow that repo's own README. If you cannot satisfy these, stop and
report; do not improvise.

## Step 5: Launch

`--extensionDevelopmentPath` is exactly what the F5 launch config passes
(`.vscode/launch.json`). The dev host also activates the extension's declared
`extensionDependencies` (`salesforce.salesforcedx-vscode-core` and
`salesforce.salesforcedx-vscode-services`, see the extension `package.json`), so those must
be installed or the extension will not activate. Passing the SFDX
folder as a positional argument pins which project opens, instead of the dev host restoring
its last folder. Run it backgrounded (it opens a real window).

```bash
command -v code     # must print a path; otherwise see the fallback below
code \
  --extensionDevelopmentPath=<visualizer>/packages/visualizer-vscode-ext \
  <sfdx-project>
```

With Vibes, add a second flag. A dev copy loaded this way overrides an installed extension
with the same id, so the dev Vibes build wins:

```bash
code \
  --extensionDevelopmentPath=<visualizer>/packages/visualizer-vscode-ext \
  --extensionDevelopmentPath=<vibes>/packages/extension \
  <sfdx-project>
```

If `command -v code` finds nothing, use VS Code's command "Shell Command: Install 'code'
command in PATH", or call the binary from its install location (macOS:
`/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code`; Linux:
`/usr/share/code/bin/code`; Windows: `code.cmd` under the VS Code `bin` folder). For a
throwaway profile that leaves your real settings untouched, add
`--user-data-dir=<temp-dir>`.

## Step 6: Confirm, then tell the user what to open

- With Vibes, prove the dev copy is live and not the installed one:
  `pgrep -fl "<vibes-worktree-name>/packages/extension"` (read-only; do not kill what it
  finds). A hit on the worktree path
  means the dev build activated. If the path is under `~/.vscode/extensions/`, the override
  did not take: ask the user to close the dev-host window, then relaunch.
- Point the user at a concrete file for the plugin under test: an `.agent` file, any
  `*.object-meta.xml`, `*.flow-meta.xml` or `*.flexipage-meta.xml` under `force-app`.
  Open it and the visualization appears in a side panel.
- For the Vibes auto-submit check (inherently a GUI check): enter vibe-edit in the panel,
  select an element, type an instruction and submit. **Expected:** the Vibes chat receives
  the prompt and the agent starts immediately, with no manual Enter. If it only pre-fills the
  composer, the `agentforce.internal.submitPrompt` command was not available or did not
  acknowledge (see `AgentBridge.ts`): re-check that the dev Vibes copy is the active one.

Say plainly what you could and could not check. Headless checks stop at the process and bundle
checks above (the bundle check shows wiring is compiled in, nothing more); seeing the UI is the user's step.

## Iterating

- Plugin UI edited: rebuild the plugin (Step 2), recompile the extension (Step 3), then in the
  dev host run **Developer: Reload Window**. No relaunch needed.
- Visualizer core-sdk, framework or extension edited: rebuild (Steps 2 and 3), reload the window.
- Vibes edited: rebuild (Step 4), reload.

## Restore (leave the checkout as you found it)

Only if you moved a real plugins package aside and want it back (this stays inside the
visualizer worktree's `node_modules`):

```bash
SITE=<visualizer>/node_modules/@salesforce/metadata-plugins
[ -L "$SITE" ] && rm "$SITE"
[ -e "$SITE.npm-backup" ] && mv "$SITE.npm-backup" "$SITE"
```

## Related skills

- `verify` (when merged): typecheck and test the same worktrees before you look at them.
- `vsix` (when merged): package a side-loadable VSIX instead of a live dev host.
- `engine-e2e`: automated coverage of the web engine and the VS Code lane.
