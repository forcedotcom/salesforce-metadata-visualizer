---
name: qe
description: >-
  Pre-release smoke test of the Metadata Visualizer VSIX, with a checklist built from
  what actually changed. Takes a VSIX (built by the vsix skill, or the CI "Build
  Extension" artifact) plus the diff it carries (a release PR, a range of PRs, or
  "since the last vscode-ext tag"), maps changed paths to checks, installs the VSIX
  into an isolated throwaway profile, runs the VS Code E2E lane against that exact
  artifact, then walks the user through the checks automation cannot do. Produces a
  pass/fail table and a go / no-go recommendation. It never publishes. Use when
  someone says "smoke test the VSIX", "QE the release", "test this build before we
  release", "is vscode-ext ready to ship", "release checklist", or "what should I
  click through for this release".
---

# qe

The gate between "the release PR is green" and "merge it". CI proves the source builds
and the suites pass. This skill proves the **packaged artifact** installs and behaves,
and tells a human exactly what to look at for **this** diff instead of a generic checklist.

## Safety posture

- It does not publish, tag, merge or push. A "go" is a recommendation; merging the
  release PR is a separate, explicit decision (see the `release` skill).
- It never touches your own VS Code profile. Install and tests use a temporary
  `--user-data-dir` and `--extensions-dir` that are deleted at the end.
- It never edits source. Findings go in the report; fixes go through a normal PR.
- Run commands as bare, absolute-path commands (`git -C`, `npm --prefix`); this machine
  re-prompts on `cd`-compound and env-prefixed commands.

## Inputs

| Input | Default | Meaning |
|---|---|---|
| VSIX | none | Absolute path. If absent, offer: build one with the `vsix` skill, or download the CI artifact: `gh run download <run-id> --repo forcedotcom/salesforce-metadata-visualizer -n <vsix-artifact-name> -D <fresh-dir>` |
| Scope | the open `release/vscode-ext@*` PR if exactly one exists | What the VSIX carries: a release PR number, a list of PR numbers, or a git range |
| `--no-e2e` | off | Skip the automated run (for a machine that cannot open VS Code) and report that it was skipped |

Download artifacts into their own new, empty directory. Never run anything from inside a
downloaded directory.

## Step 1: Establish what changed

```bash
git -C <repo> fetch origin main --tags
# last published extension tag, and everything since it
git -C <repo> tag -l 'vscode-ext@*' --sort=-v:refname        # first line = last release
git -C <repo> log --oneline <last-tag>..<head> -- packages/ .github/
git -C <repo> diff --name-only <last-tag>..<head>
```

For a release PR, use its merge base and head instead of `<last-tag>..<head>`.
List the PRs inside the range (`gh pr list --state merged --search "merged:>=<date>"` or
parse merge commits), and read each title. Also note what the VSIX embeds:
`unzip -l <vsix> | rg 'dist/plugins/.*/ui'` for plugin ids and the plugins version
(`unzip -p <vsix> extension/package.json | jq '.version'`). A package version that does not match the
release PR's `package.json` is a **blocker**: stop and report it.

## Step 2: Build the checklist from the diff

Always include the **Baseline** group. Add a group when a changed path matches its trigger.
Say which triggers matched and which did not, so the user can see why a group is absent.

| Group | Trigger (changed paths) | What to check |
|---|---|---|
| **Baseline** | always | VSIX installs on a clean profile; extension activates with no error toast; opening each supported metadata file type draws a visualization; no `Output > Salesforce Metadata Visualizer` errors |
| **Commands and settings** | `visualizer-vscode-ext/package.json`, `src/activation/**`, `registerCommands.ts` | Every changed or new command appears in the palette and title/context menus and runs; settings in `contributes.configuration` show and take effect; an old setting value still loads |
| **Webview host** | `VSCodeVisualizationEngine.ts`, `src/visualization/webview/**`, `modes/**` | Side panel opens beside the text editor; unsaved-changes notice appears for a dirty file and clears on save; switching files with `autoLoadVisualization` on re-renders; theme switch (light/dark) restyles the panel |
| **Host contract** | core-sdk `webviewMessageTypes.ts`, `HostCommunicationUtils.ts` | A plugin loads data on first open; a live edit and save updates the view; a forged message from another frame is ignored (covered by E2E; confirm green) |
| **Plugins** | plugin id folders in the embedded `dist/plugins/`, plugins pin in `framework/package.json` | One file per embedded plugin renders: schema (`*.object-meta.xml`), flexipage, agent, flow, permission set; each draws its fixture label with no error panel |
| **Vibe-edit** | `core-sdk/src/sdk/hooks/vibe-edit/**`, `AgentBridge` | Select an element, type an instruction, submit: the prompt reaches the chat (and with Vibes loaded, the agent starts without a manual Enter); a prompt with no selection sends nothing |
| **Payload API** | `payload-api`, `showVisualizerData`, `updateVisualizerData` | The command shows and updates a payload-only plugin from a caller |
| **Telemetry** | `TELEMETRY_EVENT`, `relayTelemetryEvent` | Events carry only closed-list values and counts (no prompt text, names, paths or ids). Check the code path, not live traffic |
| **Upgrade** | version bump of the extension | Install over the previous published version in a profile that has it: settings and state survive, no duplicate commands |
| **Docs / CI only** | only `.md`, `.github/**`, tests | Baseline only; say "no runtime change" |

Mark each row **auto** (the E2E lane covers it, see Step 4) or **manual** (a person must look).
If a changed path matches nothing above, do not skip it: add a row "uncovered path: `<path>`"
and say what you could not map.

## Step 3: Install into an isolated profile

```bash
QE=$(mktemp -d)                                  # fresh, empty, outside the repo
CODE="/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code"
"$CODE" --user-data-dir "$QE/user" --extensions-dir "$QE/ext" --install-extension <vsix> --force
"$CODE" --user-data-dir "$QE/user" --extensions-dir "$QE/ext" --list-extensions --show-versions
```

Confirm the visualizer shows the version from Step 1. The Salesforce core extension pack is
needed for some commands; the E2E lane installs the real `salesforcedx-vscode-core` for you.
Remove `$QE` when done.

## Step 4: Run the automated lane against the artifact

```bash
npm --prefix <repo> run build:core-sdk
npm --prefix <repo> run build:framework
npm --prefix <repo> run build:visualizer
npm --prefix <repo> run test:e2e:vscode
```

Use the checkout the VSIX was built from. The environment variable `E2E_VSIX` (set to the
VSIX's absolute path) makes the lane install and test the packaged artifact instead of the
source build. Do not write it as an inline `E2E_VSIX=... npm ...` prefix: that form breaks
permission matching on this machine. Put the `export`/run lines in a small throwaway script
under the QE temp directory and run that script, or ask the user to run the command in their
own shell with the variable set (they can type it with a leading `!` to run it in this session).
Read `packages/e2e/vscode/README.md` for the current variables. A local run opens a real
window; tell the user before starting it.

Record: pass/fail counts, any test that passed only on retry (treat as a failure signal),
and the first failing test with its real output. A lane run against the **source** build, not
the VSIX, does not count for this step: say so if that is all you could do.

## Step 5: Manual walkthrough

Open the dev VS Code with the isolated profile (`--user-data-dir`/`--extensions-dir` from Step 3)
and a sample SFDX project (ask the user which; the repo's E2E fixtures at
`packages/e2e/test-data/metadata` work if nothing else is handy). Present the manual rows one
group at a time, each as: **what to do, what you should see, what a failure looks like**. Ask the
user to answer pass / fail / skipped per row. Do not mark a manual row passed on your own.

## Step 6: Report

```
QE: vscode-ext X.Y.Z (VSIX sha256 <first 12>), base <tag>, <n> PRs
Artifact: installs ✅  version matches release PR ✅  plugins embedded: schema, flexipage, agent, flow, permissionset
Automated (VS Code E2E on the VSIX): 41/41 ✅  (0 retried)
Manual:  Baseline 4/4 ✅ · Commands 3/3 ✅ · Vibe-edit 2/3 ❌ (<what failed>) · Upgrade ⏭ skipped (<why>)
Uncovered paths: <none | list>
Recommendation: GO | NO-GO | GO WITH KNOWN ISSUES (<list>)
```

Rules:

- **NO-GO** for: version mismatch, install failure, any automated failure, any manual failure in
  Baseline, or a failure in a group the diff touched.
- A skipped row is listed as skipped with the reason; it is not a pass. Say what remains unverified.
- Attach the commands you ran so the result can be reproduced. State the VSIX path and base SHA.
- End with the next safe step: merge the release PR (the `release` skill owns that, after an
  explicit yes), or fix and rebuild the VSIX with `vsix` and run this again.

## Related skills

- `vsix`: builds the artifact this skill tests.
- `release`: owns the merge-is-publish step that follows a GO.
- `engine-e2e`: the automated lanes this skill drives; read it before extending coverage.
- `release-retro`: after the release, record what this gate caught and missed.
