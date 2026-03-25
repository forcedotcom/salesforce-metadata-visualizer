# Release Checklist

> Full publishing guide: [contributing/publishing.md](../../../contributing/publishing.md)

## Before Starting

- [ ] All intended changes are merged to `main`
- [ ] CI is green on `main`
- [ ] You have confirmed the correct bump type (patch/minor/major) for this release

## Already Completed (by Prepare Release workflow)

The `prepareRelease.yml` workflow has already:

- [x] Created the `release/<package>@<version>` branch from `main`
- [x] Bumped the version in the package's `package.json`
- [x] Generated an initial CHANGELOG entry
- [x] Opened this PR targeting `main`

## Review

- [ ] Version in `package.json` matches the expected release version
- [ ] CHANGELOG entry is accurate and complete -- add any missing items
- [ ] No unintended file changes in the diff
- [ ] If `core-sdk`: verify `peerDependency` ranges in downstream packages are compatible

## After Merge

> Do **not** squash merge this PR. Use a regular merge commit.

After merging, `releasePackage.yml` triggers automatically. You should:

- [ ] Monitor the workflow run in the **Actions** tab

## Verify

- [ ] Git tag `<package>@<version>` was created
- [ ] GitHub Release exists with correct release notes
- [ ] For `core-sdk`: verify `repository_dispatch` was sent to the plugins repo (check plugins repo Actions)
- [ ] For `salesforcedx-vscode-metadata-visualizer`: verify VSIX artifact is attached to the GitHub Release
- [ ] Communicate the release to the team
