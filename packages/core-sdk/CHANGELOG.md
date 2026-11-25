# [1.10.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/core-sdk@1.9.0...core-sdk@1.10.0) (2026-11-25)


### Bug Fixes

* **core-sdk:** address vibe-edit host bridge review round 2 @W-23038638@ ([383b1a3](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/383b1a33f8989c04b8540951a883207371767635))
* **core-sdk:** format composer vibe-edit UI to satisfy lint @W-24036386@ ([b5cc93f](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/b5cc93f976769d67d6cca049d43c03e3f7db1808))
* **core-sdk:** harden vibe-edit host bridge per review @W-23038638@ ([db1a591](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/db1a5917f0b2f4a23d3c0c3d69d81e0183de9296))
* **core-sdk:** ship SelectModeAffordances.css in dist @W-23038638@ ([7657612](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/7657612c218a67ee60ad4ad4d0d5cf46cd5d30d1))
* **vibe-edit:** acknowledge and validate host submissions ([06d386c](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/06d386c40362407acd71eafb738f7be44c2667e1))
* **vibe-edit:** add submit timeout, restore focus on composer close ([1be0ec3](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/1be0ec3797ee56cefea731bdb47ab9cb9d8128fe))
* **vibe-edit:** address PR review - DUPLICATE delivery, composer a11y, mention cap ([b3a0c8b](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/b3a0c8b0465fefb9f1e60c3737533cd4fa187303))
* **vibe-edit:** address review - ack missing selection graph, a11y status and header group ([1863f09](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/1863f0927c2711c12cef8d203ed83859e53fb9d2))
* **vibe-edit:** address review - host-owned chat routing, submit gate, double-send guard ([4b69f16](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/4b69f16b9ca466a04ad36fddf4efd24156840563))
* **vibe-edit:** block expired org sessions @W-23038638@ ([50ed5dc](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/50ed5dc5b5de34f0991df5ae75248f5dc588ff8b))
* **vibe-edit:** commit generated vibes-ui artifacts; drop private-registry dep from install/CI ([bc9bd7f](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/bc9bd7f86b1b47afed88f7a30826e6902f3ce919))
* **vibe-edit:** dock composer at bottom, drop send dialog, keep one chat per session ([ee9eead](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/ee9eeadb444115b8f5b8e1bf5b34b5ad037bdb8c))
* **vibe-edit:** improve composer placement and org capability checks @W-23038638@ ([5947daa](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/5947daa2ed23d0aa021beadf2bf53b18a55b2963))
* **vibe-edit:** match Vibes CTA icon, panel shade and empty-composer caret ([7cccaca](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/7cccaca0f976f284244d5bbb0c1508da967def2a))
* **vibe-edit:** match Vibes select-to-edit composer and send [@element](https://git.soma.salesforce.com/element) mentions ([dce6bee](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/dce6beea378d62c53a4984f8ffc20245648a0d81))
* **vibe-edit:** move composer docking rule into the imported overrides stylesheet ([720dc29](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/720dc2946f8e3cbce9a7408dd05776eace8c93bb))
* **vibe-edit:** refine composer and submit handling @W-23038638@ ([7b21fe5](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/7b21fe5cd8a13be6ae7ff4085de7d97ac8588247))
* **vibe-edit:** remove mic button from composer to match Vibes ([7edae35](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/7edae35cbcdd680c4222efd00c95a02c8b58ff65))
* **vibe-edit:** show caret in empty composer ([0f42f81](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/0f42f814aa7611bbc11506122d8f1f6f5ad0000f))
* **vibe-edit:** show only the generic send-failure message ([ad6f3ec](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/ad6f3ec6936833e51453ca8e3b3e138fe83cc5ce))
* **vibe-edit:** single vibes delivery channel with auto-retry, drop clipboard fallback (W-23038638) ([f3f303f](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/f3f303f9dd989733361e8b9bfbb0b3ad3eea79ef))
* **vibe-edit:** trim edit-delivery to submit->clipboard; PR [#117](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/117) review (W-23038638) ([173f1e2](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/173f1e2924c2e162afa5cda11e88f87b33644bee))
* **vibe-edit:** use Vibes admission feedback @W-23038638@ ([fe3253e](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/fe3253e49bd6138b0f0a3071490431394a15168d))


### Features

* **core-sdk:** add host-controlled Vibe Edit v2 bridge @W-23038638@ ([9d3faad](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/9d3faadbbee5d8503aba54285ac233e24f71dced))
* **core-sdk:** add iframe-to-host telemetry contract and host relay @W-24694232@ ([#153](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/153)) ([7af4da3](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/7af4da355b53045d69ffc973796a007145ceaaa7))
* **core-sdk:** emit Vibe Edit selection and abandon telemetry @W-24694237@ ([#154](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/154)) ([f599215](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/f59921510954345c5b1a15de6e749dcfefced055))
* **core-sdk:** keep Vibe Edit selection on canvas click and resolve partial card marquee @W-23038638@ ([894767b](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/894767b6a6ab717cc669830bd0ba999a0665678d))
* **core-sdk:** publish selection anchor box and Builder Central selection styling for host chrome @W-23038638@ ([f2f1902](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/f2f1902997245693cfb288f2cbadbabb13863d38))
* **core-sdk:** replay select-any-element hint toast and selectable glow when Vibe Edit arms @W-23038638@ ([67ecc7e](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/67ecc7ec48f86091ed983bc8e5a995248c31af94))
* **vibe-edit:** add vibes.submit auto-run channel to AgentBridge ([9e91822](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/9e91822966b888e7fbe04d6aa7a8ff27008f73ab))
* **vibe-edit:** adopt vibes-ui Select-to-Edit UI in VS Code host via pre-bundled JS/CSS ([9c77654](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/9c77654a50dbcd621bda22eafdc19f53b0c3086f))
* **vibe-edit:** graft VS-Code-only composer UI onto useVibeEdit engine (W-23038638) ([fa3b101](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/fa3b101524bfdfbe36710791b29edd2cac01eadd))
* **vibe-edit:** replace vibes-ui with a self-contained Select-to-Edit composer ([01b8f31](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/01b8f31d893a842d551e88f0eb5997cee22bfe3d))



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



