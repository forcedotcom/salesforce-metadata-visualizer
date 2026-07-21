<!--
Copyright (c) 2026, Salesforce, Inc.
All rights reserved.
Licensed under the BSD 3-Clause license.
For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
-->

# Metadata Visualizer Docs Site

The onboarding & reference hub for the Salesforce Metadata Visualizer team,
built with [Docusaurus](https://docusaurus.io/) and published to a **private**
GitHub Pages site via GitHub Actions.

## Where the content lives

- **Authored markdown:** `../docs/` (repo root) — this is the source of truth and is tracked in git.
- **Site app:** this folder (`docs-site/`) — the Docusaurus build tooling. It is **not** a monorepo workspace, so it is excluded from the root `build`, `test`, `lint`, and `typecheck` scripts and has its own `package.json` and lockfile.

Edit the markdown under `../docs/`; this app just renders it.

## Local development

```bash
cd docs-site
npm install          # first time only — uses this folder's own lockfile
npm start            # dev server with hot reload at http://localhost:3000/salesforce-metadata-visualizer/
npm run build        # production build into docs-site/build (gitignored)
npm run serve        # preview the production build locally
```

## Deployment

Pushes to `main` that touch `docs/**` or `docs-site/**` trigger
`.github/workflows/deploy-docs.yml`, which builds the site and publishes it to
GitHub Pages. The site is private — visibility is controlled by the repo's Pages
settings (Enterprise access only).

## Conventions

- One `.md`/`.mdx` file per page under the section folder that matches the sidebar.
- Order pages within a section using `sidebar_position` front matter.
- Internal links must resolve — `onBrokenLinks: 'throw'` fails the build on dead links.
- Link out to gated internal resources (Google Docs, Slack, GUS) rather than copying their contents.
