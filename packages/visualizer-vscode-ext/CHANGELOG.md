# Changelog

All notable changes to `salesforcedx-metadata-visualizer-vscode` will be documented in this file.

# 1.5.0

## Added

- We added **Vibe Editing**: select elements in a compatible metadata visualization, describe the change you want, and send it directly to Agentforce Vibes for execution.
- We added automatic visualization refreshes after Vibes edits the source metadata, so the diagram stays synchronized with the file.

# 1.4.0

## Added

- We shipped improvements to the **Agent Visualizer**.

# 1.3.0

## Added

- We added **Permission Set visualization**, so you can now open permission set metadata files and explore their contents as an interactive diagram.

# 1.2.0

## Added

- We added a **Flow Visualizer** that renders Salesforce Flow metadata as an interactive diagram, so you can inspect flow elements, connectors, and decision paths visually.

## Changed

- We raised the minimum required Node.js version to **22**. If you build or contribute to the extension locally, make sure your environment runs Node.js 22 or later.

# 1.1.0

## Added

- We added an **Agent Visualizer** that renders agent script metadata as an interactive diagram, so you can explore agent's subagents, actions, and their relationships visually alongside the agent script.
- We added a build-time generator that expands **`salesforce.metadataVisualizer.enabledPlugins`** in your VS Code settings to include every registered plugin, so newly added visualizers show up automatically as toggleable settings without editing `package.json` by hand.

## Changed

- We switched host-to-webview plugin data delivery to **`postMessage`**, replacing global-scope injection. Visualizations now request their data at runtime, which is more secure and lets plugins receive live updates without a full reload.
- We isolated errors on a per-invocation basis so concurrent visualizations no longer bleed error state across each other, and plugins can surface file-specific titles and subtitles derived from the parsed metadata via the new `extractMetadataInfo` hook.

# 1.0.2

## Fixed

- We fixed an issue where visualizations stopped rendering after updating to **VS Code 1.116** due to a change in how VS Code handles webview content.

# 1.0.1

## Fixed

- We fixed an issue where the editor tab group remained locked after closing a visualization panel.
- We fixed a spelling error in the unsupported file type message.

## Changed

- We updated plugin names in settings to be more user-friendly: **FlexiPage** is now **Flexipages (Beta)** and **DataModel** is now **Data Model**.
- We improved the description for the **Enabled Plugins** setting to be clearer about how to show or hide visualizations.

# 1.0.0

## Added

- We added interactive metadata visualization directly in VS Code — open any supported Salesforce metadata file and click "Visualize" to see it as a diagram.
- We added multiple entry points for visualization: editor title button, right-click context menu in the Explorer, and the Command Palette.
- We added a split-panel layout that shows the metadata XML alongside its visualization, with full-screen mode for an immersive view.
- We added real-time updates so the visualization refreshes automatically as you edit the metadata file.
- We added a plugin system powered by `@salesforce/metadata-visualizer-core` and `@salesforce/metadata-plugins`, with built-in support for FlexiPage (Lightning Page) and Schema (Data Model ERD) visualizations.
- We added per-plugin enable/disable toggles via `salesforce.metadataVisualizer.enabledPlugins` settings, so you can control which visualizations are active.
- We added an auto-load setting (`salesforce.metadataVisualizer.autoLoadVisualization`) that automatically opens the visualization when you switch to a supported metadata file.
- We added a "List Visualizer Plugins" command to view all loaded plugins with their metadata, supported file types, and authors.
- We added cross-extension integration support so other extensions (like Agentforce) can query visualization capabilities and register custom visualizers.
- We added telemetry for tracking visualization sessions, plugin usage, and performance metrics.
- We added VS Code theme support including light, dark, and high-contrast themes with consistent styling across all visualizations.
- We added Content Security Policy enforcement for all webview content to prevent XSS and other injection attacks.
