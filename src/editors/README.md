## Salesforce Metadata Editors (Framework)

This folder contains the custom editor subsystem used by the Salesforce Metadata Visualizer extension. Teams can build and distribute metadata editors as standalone npm packages that the extension discovers and routes to at runtime.

### Quick start for plugin authors

1) Create an npm package and expose a plugin class that implements the minimal interface:

```ts
export interface MetadataEditorPlugin {
  id: string;
  displayName: string;
  filePattern: string | string[];
  viewType: string;
  priority?: 'default' | 'option';
  register(context: vscode.ExtensionContext): vscode.Disposable;
  getProvider?(): vscode.CustomTextEditorProvider;
}
```

2) Export your plugin from your entry file:

```ts
export default class PermissionSetEditorPlugin implements MetadataEditorPlugin { /* ... */ }
```

3) Add discovery hints in package.json (any one works):

```json
{
  "name": "sfdx-permissionset-editor",
  "keywords": ["sfdx-metadata-editor"],
  "sfdxEditor": "dist/plugin.js"
}
```

4) Install your package in a Salesforce project workspace (or add an absolute path via `salesforceMetadataVisualizer.editorPluginPaths`).

5) Enable `salesforce-metadata-visualizer.enableCustomEditors` in VS Code settings and reload.

### How routing works

- The extension always registers a generic custom editor provider with viewType `salesforce.metadataEditor` and selector `*-meta.xml`.
- When a file opens, the provider finds matching plugins by `filePattern` and picks the first with `priority: 'default'`, otherwise the first match.
- If no plugin matches or creation fails, it falls back to the standard text editor.

### Plugin structure recommendations

- Return a `vscode.CustomTextEditorProvider` from `getProvider()`; use it to implement your editor UI.
- Perform heavy initialization in `register(context)` and dispose via its returned `Disposable`.
- Prefer `retainContextWhenHidden: true` for complex webviews to improve tab switching.

### Discovery rules

An installed package is treated as an editor plugin if any of these is true:
- Name matches `sfdx-*-editor` (e.g., `sfdx-permissionset-editor`).
- `keywords` includes `sfdx-metadata-editor`.
- `sfdxEditor` points to your entry file.

Entry resolution order: `sfdxEditor`, `main`, then common defaults: `dist/index.js`, `dist/plugin.js`, `lib/index.js`, `lib/plugin.js`, `index.js`, `plugin.js`.

### Settings

- `salesforce-metadata-visualizer.enableCustomEditors`: enable/disable the custom editor subsystem.
- `salesforceMetadataVisualizer.editorPluginPaths`: additional absolute paths to scan for editor plugins.

### Multiple editors from a single npm package

Preferred pattern: export a function `getAllEditors()` returning an array of `MetadataEditorPlugin` instances. Example:

```ts
import PermissionSetEditorPlugin from './permset';
import ProfileEditorPlugin from './profile';

export function getAllEditors() {
  return [
    new PermissionSetEditorPlugin(),   // handles *.permissionset-meta.xml
    new ProfileEditorPlugin()          // handles *.profile-meta.xml
  ];
}
```

The discovery mechanism will call `getAllEditors()` if present and register all returned plugins. Each plugin must have a unique `id` and `viewType`.

### Coexistence with visualizer plugins

Visualizer plugins can optionally provide editing via the SDK `IMetadataEditor`. You can publish a single package offering both visualization and editing, or separate packages; routing is handled independently.

### Fallback behavior

If custom editors are disabled or no plugin matches, the generic provider will reopen the file in the default text editor.

### Migration from salesforce-metadata-editors

- Map your existing `MetadataEditorPlugin` implementation to this framework’s interface.
- Ensure discovery hints are present and export your plugin as default.
- You no longer need your own activation/provider registration; the visualizer handles discovery and routing.

### Troubleshooting

- Enable the setting, reload the window, and check the Output/Developer Tools console for discovery logs.
- Ensure your package is in workspace `node_modules` or listed in `editorPluginPaths`.
- Verify your `filePattern` matches filenames (e.g., `*.permissionset-meta.xml`).

