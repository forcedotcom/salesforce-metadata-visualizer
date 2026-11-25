---
name: publish-vsix
description: Build and publish VSIX to VSCode Marketplace and OpenVSX. Standalone skill for quick Marketplace updates without full monorepo release coordination.
---

# Publish VSIX

Build the VS Code extension VSIX package and publish to VSCode Marketplace and OpenVSX independently. Use this for quick Marketplace updates, pre-release testing, or manual version control without coordinating a full monorepo release.

## Arguments

- `--dry-run` — Build VSIX and validate; do NOT publish to any registry
- `--marketplace-only` — Publish to VSCode Marketplace only (skip OpenVSX)
- `--openvsx-only` — Publish to OpenVSX only (skip VSCode Marketplace)
- `--prerelease` — Mark as pre-release on VSCode Marketplace (allow installation alongside stable)
- `--version <semver>` — Override the version in package.json (e.g., `--version 1.4.0-rc.1`). Useful for pre-release testing without editing package.json

## Workflow

### Step 1: Resolve Version

Determine the version to publish:

1. If `--version` passed, use that version
2. Otherwise, read version from `packages/visualizer-vscode-ext/package.json`
3. Report the version to user

```
Version to publish: 1.4.0
Prerelease: No
Target registries: VSCode Marketplace, OpenVSX
```

### Step 2: Build VSIX

Build the extension package:

```bash
cd packages/visualizer-vscode-ext

# Install deps if needed
npm ci

# Build the extension
npm run build

# Package as VSIX
vsce package --out visualizer-$(jq -r .version package.json).vsix
```

**Validate build:**

- [ ] No build errors
- [ ] VSIX file created (`visualizer-X.Y.Z.vsix`)
- [ ] File size is reasonable (typically 1-3 MB)

**Output:**

```
✓ Built successfully: packages/visualizer-vscode-ext/visualizer-1.4.0.vsix (2.3 MB)
✓ Contains: extension.js, extension.css, package.json, README.md, etc.
```

### Step 3: Validate VSIX Contents

Inspect the VSIX to ensure it's valid:

```bash
# VSIX is a ZIP archive — verify contents
unzip -l visualizer-1.4.0.vsix | head -20
```

**Checks:**

- [ ] Contains `extension.js` (compiled extension code)
- [ ] Contains `package.json` (manifest with version matching build)
- [ ] Contains `README.md` and `CHANGELOG.md` (documentation)
- [ ] No `.ts` source files (should be compiled)
- [ ] No `node_modules` (should be bundled, not included as folder tree)
- [ ] Size is reasonable for the platform

**Example valid structure:**

```
Archive:  visualizer-1.4.0.vsix
  Length      Date    Time    Name
---------  ---------- -----   ----
     1234  2026-11-30 10:30   extension.js
      567  2026-11-30 10:30   extension.css
     2890  2026-11-30 10:30   package.json
     4567  2026-11-30 10:30   README.md
      890  2026-11-30 10:30   CHANGELOG.md
---------                     -------
     9148                     5 files
```

### Step 4: Publish to VSCode Marketplace (optional)

If not `--openvsx-only`:

```bash
vsce publish --packagePath visualizer-1.4.0.vsix \
  $([ "$PRERELEASE" = "true" ] && echo "--pre-release" || echo "")
```

**Prerequisites:**

- `VSCODE_MARKETPLACE_TOKEN` environment variable set (GitHub Secret)
- Personal Access Token from VS Code Marketplace with `Publish` scope
- Publisher identity configured in `package.json` (`publisher` field)

**On success:**

```
✓ Published to VSCode Marketplace
  Version: 1.4.0
  Publisher: salesforce
  URL: https://marketplace.visualstudio.com/items?itemName=salesforce.metadata-visualizer
```

**Common errors:**

| Error                            | Cause                        | Fix                                              |
| -------------------------------- | ---------------------------- | ------------------------------------------------ |
| `401 Unauthorized`               | Invalid/expired token        | Regenerate `VSCODE_MARKETPLACE_TOKEN`            |
| `Version already exists`         | Publishing duplicate version | Use `--version` to bump semver or prerelease tag |
| `Package integrity check failed` | VSIX corrupted               | Rebuild with `npm run build && vsce package`     |

### Step 5: Publish to OpenVSX (optional)

If not `--marketplace-only`:

```bash
npx ovsx publish visualizer-1.4.0.vsix \
  -p $OPENVSX_TOKEN
```

**Prerequisites:**

- `OPENVSX_TOKEN` environment variable set (GitHub Secret)
- OpenVSX account with extension registered
- Namespace matches publisher in `package.json`

**On success:**

```
✓ Published to OpenVSX
  Version: 1.4.0
  Namespace: salesforce
  URL: https://open-vsx.org/extension/salesforce/metadata-visualizer
```

### Step 6: Verify Publication

After publishing, verify both registries:

**VSCode Marketplace:**

```bash
curl -s https://marketplace.visualstudio.com/_apis/public/gallery/publishers/salesforce/extensions/metadata-visualizer/latest \
  | jq '.versions[0] | {version, lastUpdated}'
```

**OpenVSX:**

```bash
curl -s https://open-vsx.org/api/salesforce/metadata-visualizer \
  | jq '.versions[-1] | {version, timestamp}'
```

**Output:**

```
✓ VSCode Marketplace: version 1.4.0 published
✓ OpenVSX: version 1.4.0 published
✓ Both registries now serving the same version
```

### Step 7: Summary & Cleanup

Print final report:

```
════════════════════════════════════════════════════════════════
                        ✅ VSIX Published
════════════════════════════════════════════════════════════════

Version: 1.4.0
Built: packages/visualizer-vscode-ext/visualizer-1.4.0.vsix (2.3 MB)

Published to:
  ✓ VSCode Marketplace
    https://marketplace.visualstudio.com/items?itemName=salesforce.metadata-visualizer
  ✓ OpenVSX
    https://open-vsx.org/extension/salesforce/metadata-visualizer

Prerelease: No
Timestamps: 2026-11-30T10:30:00Z (both registries)

Cleanup: Local VSIX file removed
════════════════════════════════════════════════════════════════
```

Optional: Remove local VSIX file after successful publish (or keep for archive).

## Dry-Run Mode

With `--dry-run`:

1. **Build VSIX** — Full build as normal
2. **Validate contents** — Full validation
3. **Show what would publish** — Print the publish commands but do NOT execute them
4. **Do NOT publish** — Stop before calling marketplace/openvsx APIs
5. **Keep VSIX file** — Don't delete, so you can inspect or manually publish later

**Output:**

```
✓ VSIX built and validated: visualizer-1.4.0.vsix (2.3 MB)

Would publish to:
  - VSCode Marketplace (--pre-release flag: false)
  - OpenVSX

Publish commands:
  vsce publish --packagePath visualizer-1.4.0.vsix
  npx ovsx publish visualizer-1.4.0.vsix -p $OPENVSX_TOKEN

VSIX saved: packages/visualizer-vscode-ext/visualizer-1.4.0.vsix
(Use --dry-run with actual publish to execute the commands above)
```

## Use Cases

### Quick Pre-Release Build

Test a pre-release version before full monorepo release:

```bash
/publish-vsix --version 1.4.0-rc.1 --prerelease --dry-run
# Review output, then:
/publish-vsix --version 1.4.0-rc.1 --prerelease
```

### Marketplace-Only Update

Quick hotfix for VSCode Marketplace without touching npm:

```bash
# Update code, bump version in package.json
/publish-vsix --marketplace-only
# (OpenVSX not updated, only VSCode Marketplace)
```

### OpenVSX-Only for Specific Regions

Publish only to OpenVSX (some regions prefer it):

```bash
/publish-vsix --openvsx-only
```

### Part of Full Release

When running the full release pipeline, `/release-packages` calls this skill internally. Use `--skip-vsix` on `/release-packages` to build only without publishing, then publish separately here.

## Error Handling

**Build fails:**

- Stop immediately (no publish attempt)
- Print build output and suggest fixes
- VSIX file is NOT created

**Validation fails:**

- Stop immediately (no publish attempt)
- List validation errors (missing files, wrong structure, etc.)
- VSIX file is kept for inspection

**Marketplace publish fails:**

- OpenVSX publish does NOT proceed (stop at first failure)
- VSIX file is kept
- Suggest manual retry or investigate token

**OpenVSX publish fails:**

- Marketplace publish succeeded (not rolled back)
- VSIX file is kept
- Suggest manual retry for OpenVSX

## Implementation Notes

### VSCE (VS Code Extension CLI)

`vsce` is the official VS Code Extension CLI from Microsoft:

```bash
npm install -g @vscode/vsce
# or
npx vsce package
npx vsce publish
```

**Key flags:**

- `--out <path>` — Output VSIX file path
- `--pre-release` — Mark as pre-release (VSCode Marketplace only)
- `--packagePath <path>` — Publish pre-built VSIX (don't rebuild)

### OpenVSX

OpenVSX is a community-run, open-source alternative to VSCode Marketplace:

```bash
npm install -g ovsx
# or
npx ovsx publish <vsix-path> -p $TOKEN
```

**Setup:**

- Create account: https://open-vsx.org
- Create personal access token
- Register extension namespace (must match publisher in package.json)

### Registries

Both registries are independent — publishing to one does NOT affect the other. A user can install from either. Version numbers should match across both for consistency.

## Security & Tokens

**VSCode Marketplace Token (`VSCODE_MARKETPLACE_TOKEN`):**

- Personal Access Token (PAT) from https://dev.azure.com/
- Scope: `Marketplace (Publish)`
- Never commit to repo — store as GitHub Secret only

**OpenVSX Token (`OPENVSX_TOKEN`):**

- Personal access token from OpenVSX account settings
- Scopes: publish extensions
- Never commit to repo — store as GitHub Secret only

Both tokens should be rotated annually and revoked if compromised.

## References

- vsce CLI: https://github.com/microsoft/vscode-vsce
- VSCode Marketplace publishing: https://code.visualstudio.com/api/working-with-extensions/publishing-extension
- OpenVSX publishing: https://github.com/EclipseFoundation/openvsx/wiki/Publishing-Extensions
- VS Code Extension API: https://code.visualstudio.com/api
