# Troubleshooting

## Contents

- [Naming Conventions (Invariants)](#naming-conventions-invariants)
- [Undo a Release](#undo-a-release)
- [Version Mismatch Error](#version-mismatch-error)
- [Tag Already Exists](#tag-already-exists)
- [Cross-Repo Dispatch Failed](#cross-repo-dispatch-failed)
- [Build Failures with file: Dependencies](#build-failures-with-file-dependencies)
- [Expired svc-idee-bot SSO](#expired-svc-idee-bot-sso)
- [Manual Tag and Release Deletion](#manual-tag-and-release-deletion)

---

## Naming Conventions (Invariants)

The release workflows depend on strict naming conventions. If these are not followed, workflows will fail to detect the package or version.

| Entity         | Format                                | Example                  |
| -------------- | ------------------------------------- | ------------------------ |
| Git tag        | `<package>@<version>`                 | `core-sdk@1.2.3`         |
| Release branch | `release/<package>@<version>`         | `release/core-sdk@1.2.3` |
| Hotfix branch  | `hotfix/<package>@<version>`          | `hotfix/core-sdk@1.2.1`  |
| Package names  | `core-sdk`, `framework`, `vscode-ext` | --                       |
| Version format | Strict semver (no `v` prefix)         | `1.2.3`                  |

**Important**: Do not use a `v` prefix in versions. The tag format is `core-sdk@1.2.3`, not `core-sdk@v1.2.3`.

---

## Undo a Release

### Before merge (preparation stage only)

If you ran `prepareRelease.yml` but have not merged the PR:

1. Close the PR.
2. Delete the release branch:

```bash
git push origin --delete release/<package>@<version>
```

No tag or release has been created, so nothing else to clean up.

### After merge and release

If the release pipeline has completed and a tag/release exists:

1. Delete the GitHub Release via the UI or CLI (see [Manual Tag and Release Deletion](#manual-tag-and-release-deletion)).
2. Delete the git tag:

```bash
git push origin --delete <package>@<version>
git tag -d <package>@<version>
```

3. If a downstream `repository_dispatch` was sent (for `core-sdk`), check the plugins repo for any auto-created PR and close it.
4. Revert the merge commit on `main` if the version bump should not persist:

```bash
git revert <merge-commit-sha>
git push origin main
```

---

## Version Mismatch Error

**Symptom**: `releasePackage.yml` fails at the "Validate Version" step with an error like:

```
Error: Version in package.json (1.2.3) does not match branch version (1.2.4)
```

**Cause**: The version in the package's `package.json` does not match the version encoded in the release/hotfix branch name.

**Fix**:

1. Check the branch name: `release/<package>@<expected-version>`
2. Check `packages/<package>/package.json` for the `"version"` field.
3. If the branch name is wrong, close the PR, delete the branch, and re-run `prepareRelease.yml`.
4. If the `package.json` is wrong, push a commit to the release branch correcting the version before merging.

---

## Tag Already Exists

**Symptom**: The `tagAndRelease.yml` step fails with:

```
fatal: tag '<package>@<version>' already exists
```

**Cause**: A tag with this name was already created (possibly from a previous failed or reverted release attempt).

**Fix**:

1. Verify the existing tag points to the correct commit:

```bash
git fetch --tags
git log -1 <package>@<version>
```

2. If it points to an old/incorrect commit, delete it:

```bash
git push origin --delete <package>@<version>
git tag -d <package>@<version>
```

3. Re-run the `releasePackage.yml` workflow manually.

---

## Cross-Repo Dispatch Failed

**Symptom**: After releasing `core-sdk`, no PR appears in the plugins repo. Or after releasing plugins, no workflow triggers in the visualizer repo.

**Possible causes and fixes**:

### 1. IDEE_GH_TOKEN permission issue

The `IDEE_GH_TOKEN` secret must have `repo` scope to send `repository_dispatch` events to other repositories.

- Verify the token is configured in the repository's **Settings > Secrets and variables > Actions**.
- Verify the token has not expired.
- Verify the token has `repo` scope (not just `public_repo`).

### 2. Dispatch event not received

Check the target repository's Actions tab for recent workflow runs. The `repository_dispatch` event should appear as a trigger.

If no run appears:

- Verify the target repository has a workflow listening for the correct `repository_dispatch` event type (e.g., `core-sdk-released` or `plugins-released`).
- Check the dispatching workflow's logs for HTTP errors in the dispatch step.

### 3. Manual workaround

If the dispatch cannot be fixed immediately, manually trigger the downstream workflow:

- For plugins repo: manually run the workflow that updates the `peerDependency` version.
- For visualizer repo: manually run `onPluginsRelease.yml` via `workflow_dispatch` if supported, or create the dependency-update PR by hand.

---

## Build Failures with file: Dependencies

**Symptom**: Build fails with errors like:

```
npm ERR! Could not resolve dependency: file:../core-sdk
```

**Cause**: Packages use `file:` references in `devDependencies` for local development. These require the referenced package to exist at the expected relative path during `npm install`.

**Fix**:

1. Ensure all packages are checked out side-by-side in the expected directory structure.
2. For CI builds, verify the workflow checks out or builds dependencies in the correct order:

```
core-sdk -> framework -> vscode-ext
```

3. If running locally, ensure you have run `npm install` in the dependency package first:

```bash
cd packages/core-sdk && npm install && npm run build
cd ../framework && npm install && npm run build
cd ../vscode-ext && npm install
```

4. If the `file:` path is incorrect, check `package.json` for the `devDependencies` entry and verify the relative path matches your directory layout.

---

## Expired svc-idee-bot SSO

**Symptom**: Workflow fails with authentication errors when `svc-idee-bot` tries to push branches or create PRs.

**Cause**: The `svc-idee-bot` service account's SSO authorization for the GitHub organization has expired.

**Fix**:

1. Contact the team lead or org admin to re-authorize SSO for `svc-idee-bot` (`svc_idee_bot@salesforce.com`).
2. Go to the GitHub organization's **Settings > Security > SAML single sign-on**.
3. Find `svc-idee-bot` and re-authorize the account.
4. Verify the `IDEE_GH_TOKEN` personal access token associated with the bot is also SSO-authorized for the organization:
   - Go to **Settings > Developer settings > Personal access tokens** (on the bot's account).
   - Click **Configure SSO** next to the token.
   - Authorize it for the organization.
5. Re-run the failed workflow.

---

## Manual Tag and Release Deletion

### Delete a GitHub Release (UI)

1. Go to the repository's **Releases** page.
2. Find the release to delete.
3. Click the release title to open it.
4. Click **Delete** (top right, may require admin permissions).

### Delete a GitHub Release (CLI)

```bash
# List releases to find the one to delete
gh release list

# Delete a specific release (does not delete the tag)
gh release delete <package>@<version> --yes
```

### Delete a Git Tag

```bash
# Delete remote tag
git push origin --delete <package>@<version>

# Delete local tag
git tag -d <package>@<version>
```

### Delete Both Tag and Release

```bash
# Delete release first (it references the tag)
gh release delete <package>@<version> --yes

# Then delete the tag
git push origin --delete <package>@<version>
git tag -d <package>@<version>
```

> **Note**: Deleting a tag that a release points to will make the release show as "tag deleted" but will not remove the release itself. Always delete the release first, then the tag.
