# [1.5.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/vscode-ext@1.4.0...vscode-ext@1.5.0) (2026-10-29)


### Bug Fixes

* **vibe-edit:** acknowledge and validate host submissions ([06d386c](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/06d386c40362407acd71eafb738f7be44c2667e1))
* **vibe-edit:** add submit timeout, restore focus on composer close ([1be0ec3](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/1be0ec3797ee56cefea731bdb47ab9cb9d8128fe))
* **vibe-edit:** address PR review - DUPLICATE delivery, composer a11y, mention cap ([b3a0c8b](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/b3a0c8b0465fefb9f1e60c3737533cd4fa187303))
* **vibe-edit:** address PR review feedback ([ac7b34e](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/ac7b34e5556047ae1e9aee316f3865a3ee18cef5))
* **vibe-edit:** address review - ack missing selection graph, a11y status and header group ([1863f09](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/1863f0927c2711c12cef8d203ed83859e53fb9d2))
* **vibe-edit:** address review - host-owned chat routing, submit gate, double-send guard ([4b69f16](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/4b69f16b9ca466a04ad36fddf4efd24156840563))
* **vibe-edit:** block expired org sessions @W-23038638@ ([50ed5dc](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/50ed5dc5b5de34f0991df5ae75248f5dc588ff8b))
* **vibe-edit:** dock composer at bottom, drop send dialog, keep one chat per session ([ee9eead](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/ee9eeadb444115b8f5b8e1bf5b34b5ad037bdb8c))
* **vibe-edit:** gate select to edit by org entitlement ([f761cd5](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/f761cd55d70fe6d2e58b040e8aa2346999e88cad))
* **vibe-edit:** harden AgentBridge session state against submit races (W-23038638) ([0633c98](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/0633c985b09ff5c49d81a555e002f93aa7d59aba))
* **vibe-edit:** harden AgentBridge submit path (W-23038638) ([1685dcf](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/1685dcfce6a4c2dfb7176b171464a1d6af7be2e5))
* **vibe-edit:** harden entitlement capability cache @W-23038638@ ([acc3511](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/acc351135f0bf4d68904b10b61d4ce513f6ed462))
* **vibe-edit:** improve composer placement and org capability checks @W-23038638@ ([5947daa](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/5947daa2ed23d0aa021beadf2bf53b18a55b2963))
* **vibe-edit:** include selectable nodes in updates ([373123b](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/373123b97fbed578c7d3f2667a0aaadd46658c66))
* **vibe-edit:** refine composer and submit handling @W-23038638@ ([7b21fe5](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/7b21fe5cd8a13be6ae7ff4085de7d97ac8588247))
* **vibe-edit:** single vibes delivery channel with auto-retry, drop clipboard fallback (W-23038638) ([f3f303f](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/f3f303f9dd989733361e8b9bfbb0b3ad3eea79ef))
* **vibe-edit:** trim edit-delivery to submit->clipboard; PR [#117](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/117) review (W-23038638) ([173f1e2](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/173f1e2924c2e162afa5cda11e88f87b33644bee))
* **vibe-edit:** use Core workspace connection API @W-23038638@ ([389abbd](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/389abbde1f02be76e152e21aef764f7792c80619))
* **vibe-edit:** use Vibes admission feedback @W-23038638@ ([fe3253e](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/fe3253e49bd6138b0f0a3071490431394a15168d))
* **visualizer-vscode-ext:** escape raw control bytes in AgentBridge sanitize regex ([886d9d2](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/886d9d2c157ccd14f22eaecdbf574ec81d5a9250))


### Features

* **skills:** add breaking-change-analysis, update-documentation, raise-pr skills @W-24095679@ ([#141](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/141)) ([7ee3cc3](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/7ee3cc3bad8855d01adee242f3745b2bfccca3ac))
* **vibe-edit:** add vibes.submit auto-run channel to AgentBridge ([9e91822](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/9e91822966b888e7fbe04d6aa7a8ff27008f73ab))
* **vibe-edit:** gate select to edit in settings ([8b33440](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/8b33440ecc642c7345d4a13dcedab4b3e99fcff3))
* **vibe-edit:** graft VS-Code-only composer UI onto useVibeEdit engine (W-23038638) ([fa3b101](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/fa3b101524bfdfbe36710791b29edd2cac01eadd))
* **vibe-edit:** replace vibes-ui with a self-contained Select-to-Edit composer ([01b8f31](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/01b8f31d893a842d551e88f0eb5997cee22bfe3d))
* **vibe-edit:** reuse session conversationId across re-edits + self-heal on eviction (W-23038638) ([79f5289](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/79f5289712b145f15b2efb07e5f7ff4baa64e03c))
* **vibe-edit:** split silent spatial context from the visible instruction (W-23038638) ([16e098f](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/16e098fb8f2b8ac3c5682405a66accae1dbc5afb))
* **visualizer-vscode-ext:** wire vibe-edit host + file watcher into the VS Code engine @W-23038638@ ([7a061b8](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/7a061b813980d79f341a1bebce683c900674254b)), closes [#108](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/108) [#108](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/108) [#108](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/108)



# [1.4.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/vscode-ext@1.3.0...vscode-ext@1.4.0) (2026-09-03)


### Features

* **vscode-ext:** add by-id in-memory render seam @W-23729683@ ([#125](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/125)) ([466ba44](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/466ba445cc9152f21627552691d3ac05910d5aa2)), closes [#61](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/61) [#61](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/61) [#128](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/128) [#133](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/133)



# [1.3.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/vscode-ext@1.2.0...vscode-ext@1.3.0) (2026-08-13)


### Bug Fixes

* **vibe-edit:** harden host seam against untrusted iframe/metadata input @W-23038638@ ([4bad443](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/4bad4437edcf612342bdd69f873753eee61e9ef8))


### Features

* **selection:** selectionGraph engine in core-sdk + KO-3 fix (W-23038638) ([7cc6b0f](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/7cc6b0fa71c34e726c3640ca66e32f03ca738487)), closes [#97](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/97)



# [1.2.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/vscode-ext@1.1.0...vscode-ext@1.2.0) (2026-07-22)



# [1.1.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/vscode-ext@1.0.2...vscode-ext@1.1.0) (2026-07-10)


### Bug Fixes

* addressing review comments ([c7a57c6](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/c7a57c6460949a52bde9109cc1efea2ad4ee77de))


### Features

* **framework,vscode-ext:** error isolation, label derivation, message-based plugin data ([#78](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/78)) ([5781edc](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/5781edc48159432f58586b4a13c4dabfe49dfae5))
* using postMessage to communicate between host and webview for plugin data ([ba8d75c](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/ba8d75c033319c87f1318dc4ba81f71986e9c8c2))
* **visualizer-vscode-ext:** auto-generate enabledPlugins VS Code settings @W-23227517@ ([#95](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/95)) ([8fd13c4](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/8fd13c43bf75defa9ff4454a4eaa2200e4dbe065))



