---
name: release-retro
description: >-
  Analyze a completed Metadata Visualizer release and record what it taught us. Reads
  the release's workflow runs (timing per job, re-runs, failures), the release PR
  (follow-up commits, review time, changelog), the published result (tag, GitHub
  Release, npm / Marketplace / OpenVSX) and the dependency drift left behind, then
  produces a short retro: what went well, what cost time, what broke, and concrete
  follow-ups. After the user approves, it files the durable learnings in the wiki and
  turns follow-ups into work items. Read-only until then. Use when someone says "release
  retro", "how did the release go", "what went wrong with the release", "postmortem the
  release", "what should we fix in the release process", or after any release,
  especially one that needed a re-run, a hotfix or a manual step.
---

# release-retro

A release is a repeatable process that hides its costs: a re-run here, a hand edit to a
lockfile there. This skill measures one finished release from the evidence in GitHub and npm,
so the next release is cheaper. It reports facts first and opinions second, and it never
changes the release pipeline itself.

## Safety posture

- **Read-only** for everything GitHub, npm and git. The only writes are the two it asks
  about at the end (a wiki entry through `wiki-agent`, and work items through `gus-wi`), each
  after a separate explicit yes.
- Every claim in the report cites its source (run id, PR number, commit, npm output). A claim
  with no source goes under "Not verified", not in the findings.
- Blameless. Describe the process and the tool, not the person. Do not name authors of
  mistakes; name PRs and runs.
- No secrets in the report. Workflow logs can contain tokens' prefixes or paths: quote only the
  error line you need.

## Inputs

| Input | Default | Meaning |
|---|---|---|
| Release | the most recent `releasePackage.yml` run that finished | A tag `<alias>@<version>`, or a package alias for its latest release |
| `--chain` | off | Retro the whole cascade of a release train (for example core-sdk, then viz-core, then vscode-ext), not just one package |

Aliases and tags: `core-sdk`, `viz-core`, `vscode-ext`, `metadata-visualizer-web`; tags are
`<alias>@<version>`. Use `gh --repo forcedotcom/salesforce-metadata-visualizer` and
`git -C <repo>`; do not `cd` first.

## Step 1: Pin down the release

```bash
git -C <repo> fetch origin main --tags
git -C <repo> tag -l '<alias>@*' --sort=-v:refname           # find <version> and the previous tag
gh release view '<alias>@<version>' --repo forcedotcom/salesforce-metadata-visualizer --json tagName,publishedAt,url,assets
gh pr list --repo forcedotcom/salesforce-metadata-visualizer --state merged --search "head:release/<alias>@<version>" --json number,title,createdAt,mergedAt,commits
gh run list --repo forcedotcom/salesforce-metadata-visualizer --workflow releasePackage.yml -L 20 --json databaseId,headBranch,event,conclusion,createdAt,updatedAt
```

Select the runs for this release (the merged release PR's run; any `workflow_dispatch` dry run
on the release branch; any re-runs). Note whether it was a normal release, a hotfix
(`hotfix/<alias>@<version>`) or a dry run only.

## Step 2: Collect the evidence (read-only)

1. **Pipeline timing and failures.** For each run:
   `gh run view <id> --repo ... --json jobs,conclusion,createdAt,updatedAt` and list every job
   with its duration and conclusion. Mark the **critical path** (the longest chain: build, unit
   tests, the two E2E suites, tag, publish). Note any job that was re-run
   (`gh run view <id> --json attempt`) and read the failing lines with
   `gh run view <id> --log-failed`, quoting only the error.
2. **Release PR cost.** From the PR: time from creation to merge; the number of commits
   **after** the auto-generated one (follow-up commits are manual work: changelog curation,
   lockfile sync, plugins pin); review comments and re-requested reviews; CI failures before
   merge. Compare against the previous release of the same package.
3. **What shipped.** The changelog section for this version, and the PRs in the range
   (`git -C <repo> log --oneline <previous-tag>..<tag> -- <package dir>`). Flag a release with
   no user-visible change, or one that bundled unrelated changes.
4. **Publish result.** Tag exists; GitHub Release has the expected assets (the VSIX for
   `vscode-ext`); `npm view <name> version` equals the release; for `vscode-ext`, the Marketplace
   and OpenVSX listings show the new version. Record the time from merge to each being visible.
   A tag without an npm version (or the reverse) is a half-published release: say so first.
5. **Drift left behind.** Run the `deps-sync` read-only report (or its checks by hand): pins that
   went stale because of this release, a lockfile out of step, a plugins release not in the pin.
   Note that `notify-downstream` is disabled, so nothing else tells consumers.
6. **Follow-up fixes.** Any `fix`/`hotfix` PR or release of the same package within the next
   few days. A quick patch after a release is evidence about the release gate (`qe`).
7. **Previous retro.** If the wiki has an earlier retro for this package, read it and check
   whether its follow-ups were done. Repeated problems are the highest-value finding.

## Step 3: Classify what you found

| Class | Meaning | Example |
|---|---|---|
| **Failure** | The pipeline or the artifact was wrong | Version mismatch, tag collision, red E2E, npm step skipped |
| **Manual toil** | Correct but done by hand because the tooling does not | Lockfile sync, plugins pin bump, changelog rewrite |
| **Wait** | Time lost with nothing to do | Queue time, a slow E2E lane, an approval that sat |
| **Drift** | Consumers left behind | A pin that no longer matches the published version |
| **Gap** | A check that should have caught something and did not | A bug found after release that QE/E2E missed |
| **Good** | Worth keeping | A dry run that caught a real problem before publish |

Rank by cost (time or risk), not by how recently it happened.

## Step 4: Write the retro

Keep it to one page. Use this shape:

```markdown
## Release retro: <alias>@<version>  (<date>, <normal | hotfix>)

**Result:** <published to npm / Marketplace / OpenVSX | half-published: details>. Dispatch to published: <duration>.

| Stage | Duration | Notes |
|---|---|---|
| prepareRelease -> release PR open | ... | ... |
| Release PR open -> merge | ... | <n> follow-up commits (<what>) |
| releasePackage: build + unit | ... | ... |
| releasePackage: E2E (web, VS Code) | ... | <re-run?> |
| releasePackage: tag + publish | ... | ... |

### What went well
- <fact + source>

### What cost time or broke
1. <Class> <fact + source>. Cost: <time/risk>.

### Drift left behind
- <pin>: <current> vs <published> (<level from deps-sync>)

### Follow-ups (proposed, not filed)
| # | Action | Why | Size |
|---|---|---|---|

### Not verified
- <anything you could not read: private logs, repo variables, Marketplace listing, etc.>
```

Rules:

- Follow-ups must be concrete and small enough to be one work item ("automate the lockfile
  sync in `prepareRelease.yml`", not "improve releases"). Say which skill or workflow each would change.
- Do not recommend a process change on the strength of one occurrence unless the cost was high; flag it
  as "watch" and say what would confirm it.
- If the release had no problems, say so in two lines. Do not invent findings.

## Step 5: Record it (each write needs its own explicit yes)

1. **Wiki.** Offer to hand the retro to `wiki-agent` for the release-process page
   (`concepts/release-cycle-and-dependency-graph.md` or a retro section it chooses), with the
   evidence links. The wiki is the long-term record; do not leave the retro only in chat.
2. **Work items.** For each follow-up the user selects, use the `gus-wi` skill: search for an
   existing item first, preview, confirm, create, read back. One follow-up, one work item.
3. **Skills.** If a finding means a skill's steps are wrong or missing (for example the
   `release` failure playbook lacks a case you just hit), name the skill and the section, and
   propose the edit as a normal PR. Do not edit skills from here.

## Related skills

- `release`: drives the release this skill analyzes; its failure playbook is where new
  failure cases belong.
- `qe`: the smoke-test gate; a defect found after release is a finding about it.
- `deps-sync`: the drift report this skill reuses.
- `gus-wi`: files the follow-ups.
