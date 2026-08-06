# Changelog

All notable changes to `@salesforce/metadata-visualizer-core` will be documented in this file.

# 1.6.0

## Added

- We added the **SelectionGraph (vibe-edit) producer** to the visualization engine. When a plugin parser opts in via the new `getSelectableNodes()` hook, the framework projects the parsed metadata into a normalized `selectableNodes` list and returns it on the visualization result — a single, platform-agnostic source that both the VS Code host and the web/App Studio path forward verbatim, so plugins adopt Select-to-Edit selection with almost no host-side wiring.
- We made the selection path **degrade gracefully and never break rendering**: a parser that doesn't implement the hook simply produces no nodes (the field is omitted and vibe-edit stays off downstream), and a hook that throws is downgraded to a warning rather than failing the whole visualization.

## Changed

- We updated the bundled **@salesforce/metadata-plugins** to `^1.6.0`, which is the release that adopts the SelectionGraph `getSelectableNodes()` hook across the Schema, FlexiPage, Agent, and Flow visualizers.



# [1.5.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/viz-core@1.4.0...viz-core@1.5.0) (2026-07-22)



# [1.4.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/viz-core@1.3.0...viz-core@1.4.0) (2026-07-10)



# [1.3.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/viz-core@1.2.0...viz-core@1.3.0) (2026-07-07)


### Features

* **visualizer-vscode-ext:** auto-generate enabledPlugins VS Code settings @W-23227517@ ([#95](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/95)) ([8fd13c4](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/8fd13c43bf75defa9ff4454a4eaa2200e4dbe065))



# [1.2.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/viz-core@1.1.0...viz-core@1.2.0) (2026-06-26)


### Features

* **framework,vscode-ext:** error isolation, label derivation, message-based plugin data ([#78](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/78)) ([5781edc](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/5781edc48159432f58586b4a13c4dabfe49dfae5))



