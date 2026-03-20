# Hotfix Guide

## Contents

- [When to Hotfix](#when-to-hotfix)
- [Hotfix Flow](#hotfix-flow)
- [Steps](#steps)
- [Hotfix Checklist](#hotfix-checklist)
- [Cross-Repo Hotfix](#cross-repo-hotfix)

---

## When to Hotfix

Use a hotfix when a critical bug is found **after a release** and the fix cannot wait for the next regular release. Examples:

- Security vulnerabilities
- Data loss or corruption bugs
- Application crashes or startup failures
- Severe regressions in core functionality

For non-critical bugs, prefer a normal release cycle.

---

## Steps

### 1. Identify the Release Tag

Find the tag for the release that needs fixing:

```bash
git fetch --tags
git tag -l '<package>@*' --sort=-v:refname
```

For example, if `core-sdk@1.2.0` has a critical bug, that is your base tag.

### 2. Create the Hotfix Branch

Branch from the release tag with the new patch version:

```bash
git checkout -b hotfix/<package>@<new-version> <package>@<old-version>
```

Example:

```bash
git checkout -b hotfix/core-sdk@1.2.1 core-sdk@1.2.0
```

### 3. Apply the Fix

Make the minimal change necessary to fix the issue. Hotfixes should be small and focused.

```bash
# Make your changes
git add -A
git commit -m "fix(<package>): <description of the fix>"
```

### 4. Bump the Patch Version

Use the `prepare-release.js` script to bump the version (never edit `package.json` manually):

```bash
node scripts/prepare-release.js --package <package> --bump patch
```

Commit the version bump:

```bash
git add .
git commit -m "chore(<package>): bump version to <new-version>"
```

### 5. Push and Create PR

```bash
git push origin hotfix/<package>@<new-version>
```

Create a PR targeting `main`. The PR title should clearly indicate it is a hotfix:

```
hotfix(core-sdk): Fix critical parsing error in v1.2.1
```

### 6. Merge and Monitor

After review, merge the PR to `main` (do not squash merge). The `releasePackage.yml` workflow will detect the `hotfix/` branch prefix and run the full release pipeline automatically.

Follow [Steps 4-6 of the standard release process](./publishing.md#step-4-monitor-pipeline).

---

## Hotfix Checklist

<details>
<summary>Click to expand</summary>

### Before Starting

- [ ] Confirmed this is a critical issue requiring a hotfix (not a normal release)
- [ ] Identified the correct release tag to branch from
- [ ] Verified `main` does not already contain the fix

### Implementation

- [ ] Created hotfix branch from the release tag: `hotfix/<package>@<new-version>`
- [ ] Applied minimal, focused fix
- [ ] Bumped patch version via `prepare-release.js`
- [ ] Tests pass locally

### Review and Release

- [ ] PR created targeting `main`
- [ ] PR reviewed and approved
- [ ] PR merged (regular merge, not squash)
- [ ] Pipeline completed successfully
- [ ] Tag and GitHub Release created

### Verification

- [ ] Fix resolves the original issue
- [ ] No regressions introduced
- [ ] For `core-sdk`: downstream dispatch sent to plugins repo

</details>

---

## Cross-Repo Hotfix

If `core-sdk` requires a hotfix, downstream packages may also need coordinated releases:

1. **Hotfix `core-sdk`** following the steps above.
2. **Plugins repo**: The `core-sdk` release dispatches to the plugins repo. If the plugins repo is affected by the bug, release a hotfix there as well.
3. **`framework` and `vscode-ext`**: If these packages consume the affected `core-sdk` API, they may need patch releases to pick up the fixed version.

The same build order applies for hotfixes:

```
core-sdk -> plugins (external) -> framework -> vscode-ext
```

Only release downstream packages that are actually affected by the issue. Not every `core-sdk` hotfix requires a full chain release.
