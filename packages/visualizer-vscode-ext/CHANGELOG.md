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
