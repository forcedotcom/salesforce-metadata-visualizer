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

- **Read-only analysis by default.** Steps 1 to 4 only read GitHub, npm and git and print a
  report in chat. Nothing is written anywhere until Step 5.
- **The final writes are external side effects**: filing a wiki entry (through `wiki-agent`)
  and creating GUS work items (through `gus-wi`). EACH one needs its own explicit human yes,
  given after you show the exact payload (the wiki text and target page, or the work-item
  titles and descriptions). A yes to one does not carry to the next, or to another item. No
  answer, or a vague one, means no. Do not batch them into one question.
- Every claim in the report cites its source (run id, PR number, commit, npm output). A claim
  with no source goes under "Not verified", not in the findings.
- Blameless. Describe the process and the tool, not the person. Do not name authors of
  mistakes; name PRs and runs.
- No secrets in the report. Workflow logs can contain tokens' prefixes or paths: quote only the
  error line you need.

## Inputs

| Input | Default | Meaning |
|---|---|---|
| Release | the latest published tag of the package (`git tag -l '<alias>@*' --sort=-v:refname`) | A tag `<alias>@<version>`, or a package alias for its latest tag. Do not default to the latest `releasePackage.yml` run: it may be a dry run or a failed run that never published |
| `--chain` | off | Retro the whole cascade of a release train (for example core-sdk, then viz-core, then vscode-ext), not just one package. See "Chain mode" below |

Aliases and tags: `core-sdk`, `viz-core`, `vscode-ext`, `metadata-visualizer-web`; tags are
`<alias>@<version>`. Use `gh --repo forcedotcom/salesforce-metadata-visualizer` and
`git -C <repo>`; do not `cd` first.

### Chain mode (`--chain`)

1. Start from the tag the user named. List merged release PRs (`gh pr list --state merged
   --search "head:release/" --json number,headRefName,mergedAt`) and keep those merged within
   3 days of it (the user may widen the window); order by `mergedAt`. Each is one link of the chain.
2. Run Steps 1 to 3 once per link, then write one Step 4 section per package, in chain order.
3. Add a short "Between links" note: time from one link's publish to the next link's release PR
   opening, and any manual step (plugins pin, lockfile sync) that sat between them.
4. If the links are not clear from the PR list, ask the user which tags form the chain. Do not guess.

## Step 1: Pin down the release

```bash
git -C <repo> fetch origin main --tags
git -C <repo> tag -l '<alias>@*' --sort=-v:refname           # find <version> and the previous tag
gh release view '<alias>@<version>' --repo forcedotcom/salesforce-metadata-visualizer --json tagName,publishedAt,url,assets
gh pr list --repo forcedotcom/salesforce-metadata-visualizer --state merged --search "head:release/<alias>@<version>" --json number,title,createdAt,mergedAt,commits
gh run list --repo forcedotcom/salesforce-metadata-visualizer --workflow releasePackage.yml -L 20 --json databaseId,headBranch,event,conclusion,createdAt,updatedAt
gh run list --repo forcedotcom/salesforce-metadata-visualizer --workflow prepareRelease.yml -L 20 --json databaseId,event,conclusion,createdAt,updatedAt,displayTitle
```

The `prepareRelease.yml` run closest before the release PR's `createdAt` is the dispatch; its
`createdAt` is the start of the "Dispatch to published" clock.

Select the runs for this release (the merged release PR's run; any `workflow_dispatch` dry run
on the release branch; any re-runs). Note whether it was a normal release, a hotfix
(`hotfix/<alias>@<version>`) or a dry run only.

## Step 2: Collect the evidence (read-only)

1. **Pipeline timing and failures.** For each run:
   `gh run view <id> --repo ... --json jobs,conclusion,createdAt,updatedAt` and list every job
   with its duration and conclusion. Mark the **critical path** (the longest chain: build, unit
   tests, the two E2E suites, tag, publish).
   **Re-runs are invisible in the default view**: `gh run view <id>` and `gh run list` show only
   the latest attempt. Read `attempt` from `gh run view <id> --json attempt`, then for each N
   from 1 to `attempt` run `gh run view <id> --attempt N --json jobs,conclusion,createdAt,updatedAt`
   (or `gh api repos/forcedotcom/salesforce-metadata-visualizer/actions/runs/<id>/attempts/N/jobs`).
   Report each attempt's failed jobs and the wall time lost to the failed attempts. Read the
   failing lines of an earlier attempt with `gh run view <id> --attempt N --log-failed`
   (the latest attempt: `gh run view <id> --log-failed`), quoting only the error.
2. **Release PR cost.** From the PR: time from creation to merge; the number of commits
   **after** the auto-generated one (follow-up commits are manual work: changelog curation,
   lockfile sync, plugins pin); review comments and re-requested reviews; CI failures before
   merge. Compare against the previous release of the same package.
3. **What shipped.** The changelog section for this version, and the PRs in the range
   (`git -C <repo> log --oneline <previous-tag>..<tag> -- <package dir>`). Flag a release with
   no user-visible change, or one that bundled unrelated changes.
4. **Publish result.** Tag exists; GitHub Release has the expected assets (the VSIX for
   `vscode-ext`); `npm view <name> version` equals the release; for `vscode-ext`, the Marketplace
   and OpenVSX listings show the new version. Record the time from merge to each being visible
   only where a command gives it (GitHub Release `publishedAt`, `npm view <name> time --json`).
   Marketplace and OpenVSX publish times have no CLI source here: list them under "Not verified"
   unless the user supplies them.
   A tag without an npm version (or the reverse) is a half-published release: say so first.
5. **Drift left behind.** Check by hand (no other skill is required): for each internal
   dependency pin in the repo's `package.json` files, compare it with `npm view <name> version`;
   compare the version in `package-lock.json` for the released package with its `package.json`;
   check whether the latest plugins release is the one the host pins. Report only mismatches.
   If a `deps-sync` skill exists in `.claude/skills`, you may use its read-only report instead.
   Note that `notify-downstream` is disabled, so nothing else tells consumers.
6. **Follow-up fixes.** Any `fix`/`hotfix` PR or release of the same package within the next
   few days. A quick patch after a release is evidence about the release gate (`qe`).
7. **Previous retro.** If you have the wiki (`wiki-agent`, maintainer-local) or the user points
   you at an earlier retro for this package, read it and check whether its follow-ups were
   done. If none is reachable, say so under "Not verified". Repeated problems are the
   highest-value finding.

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
| prepareRelease dispatch -> release PR open | ... | from the `prepareRelease.yml` run (Step 1) |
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

## Step 5: Record it (external writes: STOP and ask before each)

**STOP here.** Print the Step 4 report and ask the user whether to record anything. Do nothing
further until they answer. Each write below is a separate question with its own exact payload;
after each one, stop again.

1. **Wiki (optional, maintainer-local).** Only if `wiki-agent` is available. STOP and show the
   exact entry and the target page (a retro section it chooses; the page
   `concepts/release-cycle-and-dependency-graph.md` lives in the maintainer's local wiki, not in
   this repo, so confirm it exists before naming it). Ask: "File this to the wiki? yes/no".
   Write only on an explicit yes. If there is no `wiki-agent`, offer to save the retro as a
   file in the repo or paste it into the GitHub Release notes, again only on an explicit yes.
2. **Work items.** Only if the `gus-wi` skill is available. STOP and list the proposed work
   items (title, description). For each follow-up the user selects by number: search for an
   existing item first, preview, ask for a yes on that item, create, read back. One follow-up,
   one work item, one yes. If `gus-wi` is not available, give the user the text to file by hand.
3. **Skills.** If a finding means a skill's steps are wrong or missing (for example the
   `release` failure playbook lacks a case you just hit), name the skill and the section, and
   propose the edit as a normal PR. Do not edit skills from here.

## Related skills

Some of these may not exist in this checkout yet; this skill works without them (see Steps 2
and 5 for the fallback).

- `release`: drives the release this skill analyzes; its failure playbook is where new
  failure cases belong.
- `qe`: the smoke-test gate; a defect found after release is a finding about it.
- `deps-sync`: the drift report this skill reuses.
- `gus-wi`: files the follow-ups.
