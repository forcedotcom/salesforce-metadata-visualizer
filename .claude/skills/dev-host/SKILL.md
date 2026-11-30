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
  vibe-edit auto-submit end to end". Not for building a VSIX (use vsix) and not for
  automated tests (use engine-e2e).
---

# dev-host

Given a visualizer worktree (and optionally a plugins worktree and a Vibes worktree),
produce a running Extension Development Host you can click through. It replaces two
hand-written procedures: running the visualizer with a plugin worktree, and running it
together with Agentforce Vibes for the vibe-edit auto-submit handoff.

## Safety posture

- It opens a real VS Code window and writes only into git-ignored locations
  (`node_modules` symlinks, `dist/`). It never commits, pushes or edits source files.
- Never commit a `node_modules` symlink or a `.npm-backup` directory; do not `git add -f` them.
- Run commands as bare, absolute-path commands (`npm --prefix <dir>`, `git -C <dir>`).
  This machine re-prompts on `cd`-compound and env-prefixed commands. Variables set in
  one tool call do not survive to the next, so re-declare them or inline the paths.
- `rm -rf` on a link site is denied here: move a real package aside once, then `ln -sfn`.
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
**Never run `npm install` in the visualizer after linking:** install reverts the symlink.

## Step 2: Build, in dependency order

Build only what changed, but always in this order:

```bash
npm --prefix <visualizer> run build:core-sdk        # if core-sdk changed, or a plugin needs a fresh SDK
npm --prefix <plugins-worktree> run build           # plugin dist: tsc + React UIs
npm --prefix <visualizer> run build:framework       # if framework changed
```

If core-sdk was edited, use `verify` first so the checks run against a fresh dist.

## Step 3: Compile the extension (this re-runs the plugin-dist copy)

```bash
npm --prefix <visualizer>/packages/visualizer-vscode-ext run compile
ls <visualizer>/packages/visualizer-vscode-ext/dist/plugins/      # expect the plugin ids
```

This is the step people skip. For the Vibes handoff, `npm --prefix <visualizer> run build:visualizer`
does core-sdk's copy plus webpack in one go; check the auto-submit wiring is in the bundle:

```bash
rg -c "tryVibesSubmit|agentforce\.internal\.submitPrompt" <visualizer>/packages/visualizer-vscode-ext/dist/extension.cjs
```

## Step 4 (only with `--with-vibes`): ensure the Vibes extension is bundled

The Vibes bundle is large and self-contained. If `<vibes>/packages/extension/dist/extension.js`
exists and contains the command, skip rebuilding:

```bash
rg -c "agentforce\.internal\.submitPrompt|chat:submitPrompt" <vibes>/packages/extension/dist/extension.js
```

If it needs a rebuild (`pnpm -C <vibes> install`, then `pnpm -C <vibes> bundle`), note that it
needs pnpm, a GitHub token with package access for `@forcedotcom` packages, and a one-time
native-staging fixup. If you cannot satisfy that, stop and report; do not improvise.

## Step 5: Launch

`--extensionDevelopmentPath` is exactly what the F5 launch config passes. Passing the SFDX
folder as a positional argument pins which project opens, instead of the dev host restoring
its last folder. Run it backgrounded (it opens a real window).

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" \
  --extensionDevelopmentPath=<visualizer>/packages/visualizer-vscode-ext \
  <sfdx-project>
```

With Vibes, add a second flag. A dev copy loaded this way overrides an installed extension
with the same id, so the dev Vibes build wins:

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" \
  --extensionDevelopmentPath=<visualizer>/packages/visualizer-vscode-ext \
  --extensionDevelopmentPath=<vibes>/packages/extension \
  <sfdx-project>
```

`code` is usually not on `PATH` here; use the absolute path above.

## Step 6: Confirm, then tell the user what to open

- With Vibes, prove the dev copy is live and not the installed one:
  `ps aux | rg "<vibes-worktree-name>/packages/extension/dist"`. A hit on the worktree path
  means the dev build activated. If the path is under `~/.vscode/extensions/`, the override
  did not take: relaunch.
- Point the user at a concrete file for the plugin under test: an `.agent` file, any
  `*.object-meta.xml`, `*.flow-meta.xml` or `*.flexipage-meta.xml` under `force-app`.
  Open it and the visualization appears in a side panel.
- For the Vibes auto-submit check (inherently a GUI check): enter vibe-edit in the panel,
  select an element, type an instruction and submit. **Expected:** the Vibes chat receives
  the prompt and the agent starts immediately, with no manual Enter. If it only pre-fills the
  composer, the fallback ran instead of `tryVibesSubmit`: re-check that the dev Vibes copy
  is the active one.

Say plainly what you could and could not check. Headless checks stop at the process and bundle
checks above; seeing the UI is the user's step.

## Iterating

- Plugin UI edited: rebuild the plugin (Step 2), recompile the extension (Step 3), then in the
  dev host run **Developer: Reload Window**. No relaunch needed.
- Visualizer core-sdk, framework or extension edited: rebuild (Steps 2 and 3), reload the window.
- Vibes edited: rebuild (Step 4), reload.

## Restore (leave the checkout as you found it)

Only if you moved a real plugins package aside and want it back:

```bash
SITE=<visualizer>/node_modules/@salesforce/metadata-plugins
[ -L "$SITE" ] && rm "$SITE"
[ -e "$SITE.npm-backup" ] && mv "$SITE.npm-backup" "$SITE"
```

## Related skills

- `verify`: typecheck and test the same worktrees before you look at them.
- `vsix`: package a side-loadable VSIX instead of a live dev host.
- `engine-e2e`: automated coverage of the web engine and the VS Code lane.
