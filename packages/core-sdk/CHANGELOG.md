# [1.7.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/core-sdk@1.6.0...core-sdk@1.7.0) (2026-09-02)


### Bug Fixes

* **core-sdk:** clear hover on overlay unmount + consistent nextHover shape @W-23038638@ ([b4b1ced](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/b4b1cedc49e7b3a9e6d1cc6200b434d92d3f31af)), closes [#116](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/116)
* **core-sdk:** keep chip remove button visible when selection name is long @W-23038638@ ([88e35d5](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/88e35d5cb69429e2e638ca851922a10d53394b46))
* **core-sdk:** keep main barrel Node/ESM-safe and populate SpatialContext.fileName @W-23038638@ ([22c94f8](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/22c94f8d9d924e227387b4eae3fdf64b022564e5)), closes [#108](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/108)
* **core-sdk:** move vibe-edit UI to ./vibe-edit subpath so main entry is Node/ESM-safe @W-23038638@ ([dba445d](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/dba445df08c606f5eb641a76dd68e93fd816ce32))
* **core-sdk:** remove duplicate jsx key in tsconfig @W-23038638@ ([b1e8489](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/b1e8489fb0c27882ca1eaf5fb675f9eaa76f00f3))
* **core-sdk:** satisfy whole-repo eslint (header year + prettier) for vibe-edit @W-23038638@ ([f33ef29](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/f33ef29a93aa212706d685ee8fa544ca059814e7))
* **vibe-edit:** harden host seam against untrusted iframe/metadata input @W-23038638@ ([4bad443](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/4bad4437edcf612342bdd69f873753eee61e9ef8))


### Features

* **(core-sdk:** add displayName and defaultEnabled to MetadataPluginInfo @W-23227517@ ([3b89e0a](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/3b89e0ace05bf0d1acef25d9f4a95573e9137cfa))
* **core-sdk:** hover-to-highlight for selectable elements @W-23038638@ ([fc80f47](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/fc80f47d7ed1365e56fb173eb71dfc04f706ba21))
* **core-sdk:** style vibe-edit as Select-to-Edit pill + demo-aligned panel copy @W-23038638@ ([da1273d](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/da1273d798b67ff753ec4f08af3b16a0589bb27e))
* **core-sdk:** vibe-edit selection UX — drill-in, selected state, chip remove @W-23038638@ ([fce9570](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/fce95707bd97ad3aaebf8efe2f9ee9d3b9397c9d))
* **selection:** selectionGraph engine in core-sdk + KO-3 fix (W-23038638) ([7cc6b0f](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/7cc6b0fa71c34e726c3640ca66e32f03ca738487)), closes [#97](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/97)
* **vibe-edit:** apply design-review UI polish @W-23038638@ ([91aec2c](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/91aec2cb5a6c17082314e0415dc8d013cebcc788))
* **vibe-edit:** expose imperative toggle(type,id) from useVibeEdit ([53ffef2](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/53ffef2ff4e7c6b62add227f4a4437554b09d02d))
* **vibe-edit:** highlight finer selectables during marquee drag ([c1a40d1](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/c1a40d1fdce9035eebac15390c7cfdce157e82af))
* **vibe-edit:** produce selectableNodes + degrade useVibeEdit when absent @W-23038638@ ([fa23f9a](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/fa23f9a48055206ff111b740e89b31cba194715a))
* **vibe-edit:** stronger selection styling + panel-matched chip + square toggle icon @W-23038638@ ([4481082](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/4481082b73927e7f4022d6250125769f20125e16))
* **vibe-edit:** use crosshair cursor for marquee select mode @W-23038638@ ([f7504a6](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/f7504a6576df27007a250ccef2d829a5d6eb5711))
* **vscode-ext:** add by-id in-memory render seam @W-23729683@ ([#125](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/125)) ([466ba44](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/466ba445cc9152f21627552691d3ac05910d5aa2)), closes [#61](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/61) [#61](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/61) [#128](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/128) [#133](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/133)
* **web-adapter:** thread light theme option through visualizeMetadata ([3043fa7](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/3043fa7aba3a36f62e3ca60de7d46af5e7e04b0d)), closes [#4bca81](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/4bca81) [#fe9339](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/fe9339) [#e4a201](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/e4a201)



# [1.3.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/core-sdk@1.2.1...core-sdk@1.3.0) (2026-06-25)



