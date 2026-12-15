# E2E tests (`@salesforce/metadata-visualizer-e2e`)

Private workspace for end-to-end tests. No other package depends on it.
It holds one folder per suite, plus the test data they share.

| Suite                   | Folder         | Tests                                                                | Status |
| ----------------------- | -------------- | -------------------------------------------------------------------- | ------ |
| Web engine (Playwright) | `web-adapter/` | `WebVisualizationEngine` + the iframe bundle, through a real browser | Active |
| VS Code extension       | `vscode/`      | The extension in a real VS Code, driven by Playwright over Electron  | Active |

Both lanes share `shared/`: the per-plugin cases (`plugin-cases.ts`), selectors
(`selectors.ts`) and the no-silent-errors gate (`error-gate.ts`).

Suite details: [web-adapter/README.md](web-adapter/README.md) (web) and
[vscode/README.md](vscode/README.md) (VS Code).

## Layout

```
packages/e2e/
├── README.md          # this file (shared)
├── package.json       # private, build = noop, scripts per suite
├── tsconfig.json      # shared, covers every suite (needs the web build)
├── tsconfig.vscode.json # vscode lane + shared only (no build needed)
├── shared/            # shared by both lanes: plugin-cases, selectors, error-gate
├── test-data/         # shared test data (fixtures), see below
│   └── metadata/      # one sfdx workspace
├── web-adapter/       # web-engine suite, see web-adapter/README.md
└── vscode/            # VS Code suite, see vscode/README.md
```

## CI

| Job          | Workflow                          | Display                         | Runs on  |
| ------------ | --------------------------------- | ------------------------------- | -------- |
| `web-e2e`    | `.github/workflows/webE2E.yml`    | None (headless Chromium)        | Every PR |
| `vscode-e2e` | `.github/workflows/vscodeE2E.yml` | Virtual (`xvfb-run`), no window | Every PR |

Only the VS Code lane needs a display, and CI gives it a virtual one. No other job needs one.
`vscodeE2E.yml` takes an optional `vsix-artifact` input: it then installs and tests that packaged
VSIX instead of the source build. PRs and the release pipeline both pass the VSIX that Build Extension
made, so what ships is what was tested.
Fork PRs run both lanes with no secrets. Repo admins should set Settings > Actions > General >
"Approval for running fork pull request workflows from contributors" to
"Require approval for all external contributors" so a fork's workflows wait for a maintainer.
Locally, `npm run test:e2e:vscode` opens a visible window and runs only when started by name.

## Test data (fixtures)

`test-data/metadata/` is a small, real sfdx workspace. Suites parse these files
with the real plugins. Nothing is mocked. It sits outside the suite folders
because both suites use the same files.

```
test-data/metadata/
├── sfdx-project.json
└── force-app/main/default/
    ├── objects/SchemaTestA__c/        # + fields/RelatedB__c, fields/Status__c
    ├── objects/SchemaTestB__c/        # + fields/Description__c
    ├── objects/SchemaTestC__c/        # not linked to A or B
    ├── aiAgents/Support_Bot.agent
    ├── flows/Route_Support_Case.flow-meta.xml
    ├── permissionsets/Sales_Manager.permissionset-meta.xml
    └── flexipages/
        ├── Account_Record_Page.flexipage-meta.xml
        └── Malformed.flexipage-meta.xml
```

| File                                        | Plugin        | Used for                                                                         |
| ------------------------------------------- | ------------- | -------------------------------------------------------------------------------- |
| `objects/SchemaTestA__c` + `SchemaTestB__c` | schema        | Schema boot. `RelatedB__c` links A → B, so A's view also draws B.                |
| `objects/SchemaTestC__c`                    | schema        | Live-update target. Not linked to A, so an update to C visibly changes the data. |
| `aiAgents/Support_Bot.agent`                | agent         | Agent Script render                                                              |
| `flows/Route_Support_Case.flow-meta.xml`    | flow          | Flow render                                                                      |
| `permissionsets/Sales_Manager…`             | permissionset | Permission Set render                                                            |
| `flexipages/Account_Record_Page…`           | flexipage     | Flexipage render                                                                 |
| `flexipages/Malformed.flexipage-meta.xml`   | flexipage     | **Broken on purpose** (unclosed tag). Drives the parse-error path. Don't fix it. |

Rules:

- **Treat it as frozen.** Tests assert on what these files contain. A change
  here can hide a real contract break, so the PR must say why.
- **Keep it small.** One file per plugin is enough. This repo tests the seam,
  not each plugin's UI. Per-plugin render detail belongs in the plugins repo's
  `web-e2e` suite.
- **Fake data only.** No real org data, names, IDs or secrets.
- **Adding a plugin.** Add one minimal, valid file in its normal sfdx folder.
  Then add a boot case for it in the suite that needs it.

## PR labels

`.github/workflows/prLabeler.yml` (rules in `.github/labels.mjs`) labels the PR
and posts one sticky comment listing the matched files. It runs on `workflow_run`
after `prLabelerTrigger.yml`, so fork PRs get it too. That is all. It never
requests reviews or tags anyone. A match never fails the job; a real API error
(e.g. 401/422) does, after retrying transient ones. Release PRs (`release/*`)
are skipped.

| Label                              | Paths                                                                                                                                     |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `e2e:tests-changed`                | `web-adapter/` and `vscode/` specs and helpers; `vscode/` setup, unit and probe `.cjs`; `shared/`; `test-data/`; `labels.mjs` + its tests |
| `contract:consumer-shapes-changed` | `src/index.ts` of each package; contracts, types; vscode commands                                                                         |
