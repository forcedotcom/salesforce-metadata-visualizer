---
name: verify
description: >-
  Run the correct verification sweep after a change to the Metadata Visualizer
  monorepo, and to any plugin worktree linked to it: typecheck and test core-sdk,
  REBUILD its dist, then typecheck and test each linked plugin worktree against the
  fresh build. Use when someone says "verify the visualizer", "typecheck and test
  after this change", "did I break the plugins", "run the checks", "build core-sdk
  and test the plugins", or after any edit that touches core-sdk (or framework) and
  has plugin worktrees attached. Use it instead of hand-assembling tsc/jest/build
  commands: a core-sdk edit is invisible to linked plugins until core-sdk's dist is
  rebuilt, so a plugin check that ran before the rebuild is a false green.
---

# verify

The fast inner-loop check for a change that crosses package boundaries. It runs the
steps in the one order that makes a green result mean something, and reports a matrix
instead of prose.

Not the full CI gate. `npm run verify` (lint + typecheck + build + test) is the heavier
pre-push check; use this skill on every edit and that one before you push (see
"Scope" below).

## The trap this exists to prevent

Plugin worktrees consume core-sdk through a **symlink** to `packages/core-sdk` (source),
but they import its **built `dist/`**. After editing core-sdk TypeScript, linked plugins
keep seeing the OLD API until `build:core-sdk` runs. A plugin typecheck that passes
before the rebuild is a false green.

**Order is the whole point:** core-sdk first, rebuild its dist, plugins last. The same
holds for `framework` when a plugin or host imports its types: build it before checking
them.

## Safety posture

- Read and run only. This skill edits no source files, makes no commits and pushes nothing.
- It never runs `npm install`: install replaces linked packages with the registry copies
  and breaks the links this skill depends on. If a check needs an install, say so and stop.
- Run commands as bare, absolute-path commands (`npm --prefix <dir>`, `git -C <dir>`),
  not `cd <dir> && ...` chains or env-var prefixes; this machine re-prompts on those.

## Inputs

| Input | Default | Meaning |
|---|---|---|
| Monorepo root | the checkout you were invoked from | Where `packages/core-sdk` lives. Confirm with `git rev-parse --show-toplevel` |
| Plugin worktrees | auto-discovered (Step 0) | Plugin checkouts whose core-sdk link points at this monorepo |
| `--lint` | off | Also run lint for each package checked |
| `--full` | off | Run the full gate (`npm run verify` at the monorepo root) after the sweep |

## Step 0: Discover linked plugin worktrees

Do not hard-code plugin paths. A plugin worktree is "linked" when its
`node_modules/@salesforce/metadata-core-sdk` is a symlink that resolves into this
monorepo.

```bash
# list candidates: every worktree of the plugins repo
git -C <plugins-repo> worktree list --porcelain
# for each candidate path P, check where its core-sdk link points
readlink "<P>/node_modules/@salesforce/metadata-core-sdk"
```

Keep only those whose link target is inside the monorepo root. Print the list
("LINKED: <path>") and sweep only those: they are the ones this core-sdk build affects.
A plugin whose `node_modules` copy is a real directory (not a symlink) is not affected by a
rebuild; report it as "not linked, skipped" rather than checking it against the wrong SDK.

If there are no linked plugins, the sweep is core-sdk (and framework) only. Say that.

## Step 1: core-sdk typecheck and tests (source of truth)

```bash
npm --prefix <root> run typecheck --workspace=packages/core-sdk
npm --prefix <root> run test:core-sdk
```

Stop on the first failure and report it. There is no point checking plugins against a
broken SDK.

## Step 2: Rebuild core-sdk dist

```bash
npm --prefix <root> run build:core-sdk
```

Never skip this after a core-sdk edit. If framework or the web adapter changed too,
build in dependency order: `build:core-sdk`, then `build:framework`, then the host
(`build:visualizer` / `build:web`).

## Step 3: framework (when it changed or a plugin imports its types)

```bash
npm --prefix <root> run typecheck --workspace=packages/framework
npm --prefix <root> run test:framework
npm --prefix <root> run build:framework
```

## Step 4: Each linked plugin against the fresh dist

```bash
npm --prefix <plugin> run typecheck
npm --prefix <plugin> test
```

Use the plugin's own scripts (`package.json` is the source of truth; some plugins scope
tests, e.g. a selection-graph suite). With `--lint`, add `npm --prefix <dir> run lint`
for each package.

## Step 5: Report a matrix

```
core-sdk     typecheck ✅  tests 19/19 ✅  dist rebuilt ✅
framework    typecheck ✅  tests 40/40 ✅  dist rebuilt ✅
plugin: schema   typecheck ✅  tests 5/5 ✅   (linked to <root>)
plugin: agent    typecheck ❌  <first error, verbatim>
```

Rules:

- Report the **first** failure with its real output. Do not paraphrase an error.
- Never mark a step passed that you did not run. Skipped steps are listed as skipped, with why.
- A plugin that fails only **after** the rebuild is a core-sdk change breaking that plugin.
  Say so explicitly, and name the changed export if you can find it
  (`git -C <root> diff origin/main -- packages/core-sdk/src`).
- State which monorepo path and which plugin worktrees the result is for, so the matrix
  can be reproduced.

## Scope

- **Inner loop:** typecheck and tests, as above. Fast enough for every edit.
- **`--full`:** after the sweep, run `npm --prefix <root> run verify` (lint + typecheck +
  build + test). This is what the pre-push hook enforces; run it before handing off to
  `commit-push`.
- **E2E is separate.** The web seam suite and the VS Code lane are not part of this
  skill; use `engine-e2e` when a change touches the seams that skill lists.
- **UI changes need a look.** Typecheck and tests do not show that a plugin screen renders.
  Use `dev-host` to open it in VS Code.

## Related skills

- `dev-host`: run the extension from the same worktrees to see the change.
- `engine-e2e`: the web-engine and VS Code E2E lanes.
- `pr-review`: calls for this sweep when a PR spans core-sdk and plugins.
- `vsix`: builds a side-loadable VSIX once the checks are green.
