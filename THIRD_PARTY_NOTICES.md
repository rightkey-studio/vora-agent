<!-- 由 scripts/third-party-notices.mjs 生成，不要手改。Generated; do not edit. engine c24a38565023f08480f3832a554a676ad7479d36c0868063c85ad66ba6d3e68a 62acc78e2916fdc552dc046a73d691eaab9d905d5dc7ab5e4263fa8c1614277b -->

# 第三方声明 · Third-Party Notices

Vora Agent 以 [MIT](LICENSE) 许可发布，里面包含下列第三方软件和素材。它们各自按自己的许可提供，本文不改变这些许可。

Vora Agent is released under the [MIT license](LICENSE) and contains the third-party software and assets below. Each remains under its own license; nothing here changes those terms.

## 执行引擎 · Engine

Vora Agent 内置 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/tree/9c2670d3bce5275e0d1610272958121af87787bb)（dsh-v0.2.2-rc.5），Copyright (c) 2026 DeepSeek，MIT 许可。它自己的第三方声明见[该版本的原文](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/THIRD_PARTY_NOTICES.md)。安装后，许可原文在 `runtime/LICENSE.dsh` 和 `runtime/LICENSE.system`。

Vora Agent embeds DeepSeek Harness, MIT licensed, Copyright (c) 2026 DeepSeek. Its own third-party notices are linked above; the license texts are installed beside it.

## 源码和素材 · Included source and assets

其他来源和说明见 [NOTICE](NOTICE)。More attributions are in [NOTICE](NOTICE).

| 名称 · Name | 用途 · Used for | 许可 · License | 原文 · Text |
| --- | --- | --- | --- |
| Cindy | 伙伴系统的部分规则和代码 · Parts of the partner system | Apache-2.0 | [NOTICE](NOTICE) |
| [React Bits](https://github.com/DavidHDev/react-bits) | 部分动效组件 · Some animated components | MIT + Commons Clause | [ReactBits-LICENSE.md](packages/ui/ReactBits-LICENSE.md) |
| [Hugeicons](https://github.com/hugeicons) | 图标 · Icons | MIT | [Hugeicons-LICENSE.md](packages/icons/Hugeicons-LICENSE.md) |
| live2d-studio | 形象的渲染引擎 · Rendering engine of the figure | MIT | [LICENSE](packages/theme/live2d/LICENSE) |
| MOSS-Live | 语音通话的连接 · Connection of voice calls | MIT | [LICENSE](packages/moss-live/LICENSE) |
| [Google Sans Flex](https://github.com/googlefonts/googlesans-flex) | 字体 · Font | OFL-1.1 | [GoogleSansFlex-OFL.txt](packages/design-tokens/fonts/GoogleSansFlex-OFL.txt) |
| [IBM Plex Mono](https://github.com/IBM/plex) | 字体 · Font | OFL-1.1 | [IBMPlexMono-OFL.txt](packages/design-tokens/fonts/IBMPlexMono-OFL.txt) |

## 程序和运行库 · Programs and native libraries

代码样式的路径在安装好的应用里。Paths in code style are inside the installed application.

| 名称 · Name | 许可 · License | 原文 · Text |
| --- | --- | --- |
| [Electron](https://github.com/electron/electron) | MIT | `LICENSE.electron.txt` |
| [Chromium](https://www.chromium.org/) | BSD-3-Clause 等 · and others | `LICENSES.chromium.html` |
| [LibreOffice](https://github.com/deepseek-ai/dsh-libreoffice-kit) | MPL-2.0 | `@deepseek-ai/libreoffice-kit-*/licenses/` |
| [libvips](https://github.com/lovell/sharp-libvips) | LGPL-3.0-or-later | [sharp-libvips](https://github.com/lovell/sharp-libvips/blob/main/THIRD-PARTY-NOTICES.md) |
| [ripgrep](https://github.com/BurntSushi/ripgrep) | MIT OR Unlicense | [ripgrep](https://github.com/BurntSushi/ripgrep/blob/master/COPYING) |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Apache-2.0 | [Apache-2.0.txt](independent/Apache-2.0.txt) |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | MIT | [onnxruntime-LICENSE.txt](packages/speech/onnxruntime-LICENSE.txt) |
| [speech.cpp、ggml、cpp-httplib、miniaudio](https://github.com/nyosegawa/speech.cpp) | MIT 等 · and others | [speech.cpp-LICENSE.txt](packages/speech/speech.cpp-LICENSE.txt) |
| [Go](https://go.dev/) | BSD-3-Clause | `content-parse/THIRD_PARTY_NOTICES.txt` |

内容解析服务还包含这些 Go 模块。The content service also links these Go modules.

| 模块 · Module | 版本 · Version | 许可 · License |
| --- | --- | --- |
| [github.com/chromedp/cdproto](https://pkg.go.dev/github.com/chromedp/cdproto@v0.0.0-20250724212937-08a3db8b4327) | v0.0.0-20250724212937-08a3db8b4327 | MIT |
| [github.com/chromedp/chromedp](https://pkg.go.dev/github.com/chromedp/chromedp@v0.14.2) | v0.14.2 | MIT |
| [github.com/chromedp/sysutil](https://pkg.go.dev/github.com/chromedp/sysutil@v1.1.0) | v1.1.0 | MIT |
| [github.com/go-json-experiment/json](https://pkg.go.dev/github.com/go-json-experiment/json@v0.0.0-20250725192818-e39067aee2d2) | v0.0.0-20250725192818-e39067aee2d2 | BSD-3-Clause |
| [github.com/gobwas/httphead](https://pkg.go.dev/github.com/gobwas/httphead@v0.1.0) | v0.1.0 | MIT |
| [github.com/gobwas/pool](https://pkg.go.dev/github.com/gobwas/pool@v0.2.1) | v0.2.1 | MIT |
| [github.com/gobwas/ws](https://pkg.go.dev/github.com/gobwas/ws@v1.4.0) | v1.4.0 | MIT |
| [golang.org/x/sys](https://pkg.go.dev/golang.org/x/sys@v0.34.0) | v0.34.0 | BSD-3-Clause |

## 界面 · Interface packages

这些包编译进了界面，许可原文在[文末](#许可原文--license-texts)。These packages are bundled into the pages; their license texts are [at the end](#许可原文--license-texts).

| 包 · Package | 版本 · Version | 许可 · License |
| --- | --- | --- |
| [`@base-ui/react`](https://www.npmjs.com/package/@base-ui/react/v/1.8.0) | 1.8.0 | MIT |
| [`@base-ui/utils`](https://www.npmjs.com/package/@base-ui/utils/v/0.4.0) | 0.4.0 | MIT |
| [`@dnd-kit/accessibility`](https://www.npmjs.com/package/@dnd-kit/accessibility/v/3.1.1) | 3.1.1 | MIT |
| [`@dnd-kit/core`](https://www.npmjs.com/package/@dnd-kit/core/v/6.3.1) | 6.3.1 | MIT |
| [`@dnd-kit/sortable`](https://www.npmjs.com/package/@dnd-kit/sortable/v/10.0.0) | 10.0.0 | MIT |
| [`@dnd-kit/utilities`](https://www.npmjs.com/package/@dnd-kit/utilities/v/3.2.2) | 3.2.2 | MIT |
| [`@floating-ui/core`](https://www.npmjs.com/package/@floating-ui/core/v/1.8.0) | 1.8.0 | MIT |
| [`@floating-ui/dom`](https://www.npmjs.com/package/@floating-ui/dom/v/1.8.0) | 1.8.0 | MIT |
| [`@floating-ui/react-dom`](https://www.npmjs.com/package/@floating-ui/react-dom/v/2.1.9) | 2.1.9 | MIT |
| [`@floating-ui/utils`](https://www.npmjs.com/package/@floating-ui/utils/v/0.2.12) | 0.2.12 | MIT |
| [`@hugeicons/core-free-icons`](https://www.npmjs.com/package/@hugeicons/core-free-icons/v/4.4.0) | 4.4.0 | MIT |
| [`@hugeicons/react`](https://www.npmjs.com/package/@hugeicons/react/v/1.1.9) | 1.1.9 | MIT |
| [`@radix-ui/number`](https://www.npmjs.com/package/@radix-ui/number/v/1.1.3) | 1.1.3 | MIT |
| [`@radix-ui/primitive`](https://www.npmjs.com/package/@radix-ui/primitive/v/1.1.7) | 1.1.7 | MIT |
| [`@radix-ui/react-alert-dialog`](https://www.npmjs.com/package/@radix-ui/react-alert-dialog/v/1.1.23) | 1.1.23 | MIT |
| [`@radix-ui/react-arrow`](https://www.npmjs.com/package/@radix-ui/react-arrow/v/1.1.15) | 1.1.15 | MIT |
| [`@radix-ui/react-checkbox`](https://www.npmjs.com/package/@radix-ui/react-checkbox/v/1.3.11) | 1.3.11 | MIT |
| [`@radix-ui/react-collection`](https://www.npmjs.com/package/@radix-ui/react-collection/v/1.1.15) | 1.1.15 | MIT |
| [`@radix-ui/react-compose-refs`](https://www.npmjs.com/package/@radix-ui/react-compose-refs/v/1.1.5) | 1.1.5 | MIT |
| [`@radix-ui/react-context`](https://www.npmjs.com/package/@radix-ui/react-context/v/1.2.2) | 1.2.2 | MIT |
| [`@radix-ui/react-context-menu`](https://www.npmjs.com/package/@radix-ui/react-context-menu/v/2.3.7) | 2.3.7 | MIT |
| [`@radix-ui/react-dialog`](https://www.npmjs.com/package/@radix-ui/react-dialog/v/1.1.23) | 1.1.23 | MIT |
| [`@radix-ui/react-direction`](https://www.npmjs.com/package/@radix-ui/react-direction/v/1.1.4) | 1.1.4 | MIT |
| [`@radix-ui/react-dismissable-layer`](https://www.npmjs.com/package/@radix-ui/react-dismissable-layer/v/1.1.19) | 1.1.19 | MIT |
| [`@radix-ui/react-dropdown-menu`](https://www.npmjs.com/package/@radix-ui/react-dropdown-menu/v/2.1.24) | 2.1.24 | MIT |
| [`@radix-ui/react-focus-guards`](https://www.npmjs.com/package/@radix-ui/react-focus-guards/v/1.1.6) | 1.1.6 | MIT |
| [`@radix-ui/react-focus-scope`](https://www.npmjs.com/package/@radix-ui/react-focus-scope/v/1.1.16) | 1.1.16 | MIT |
| [`@radix-ui/react-hover-card`](https://www.npmjs.com/package/@radix-ui/react-hover-card/v/1.1.23) | 1.1.23 | MIT |
| [`@radix-ui/react-id`](https://www.npmjs.com/package/@radix-ui/react-id/v/1.1.4) | 1.1.4 | MIT |
| [`@radix-ui/react-menu`](https://www.npmjs.com/package/@radix-ui/react-menu/v/2.1.24) | 2.1.24 | MIT |
| [`@radix-ui/react-popover`](https://www.npmjs.com/package/@radix-ui/react-popover/v/1.1.23) | 1.1.23 | MIT |
| [`@radix-ui/react-popper`](https://www.npmjs.com/package/@radix-ui/react-popper/v/1.3.7) | 1.3.7 | MIT |
| [`@radix-ui/react-portal`](https://www.npmjs.com/package/@radix-ui/react-portal/v/1.1.17) | 1.1.17 | MIT |
| [`@radix-ui/react-presence`](https://www.npmjs.com/package/@radix-ui/react-presence/v/1.1.10) | 1.1.10 | MIT |
| [`@radix-ui/react-primitive`](https://www.npmjs.com/package/@radix-ui/react-primitive/v/2.1.10) | 2.1.10 | MIT |
| [`@radix-ui/react-radio-group`](https://www.npmjs.com/package/@radix-ui/react-radio-group/v/1.4.7) | 1.4.7 | MIT |
| [`@radix-ui/react-roving-focus`](https://www.npmjs.com/package/@radix-ui/react-roving-focus/v/1.1.19) | 1.1.19 | MIT |
| [`@radix-ui/react-scroll-area`](https://www.npmjs.com/package/@radix-ui/react-scroll-area/v/1.2.18) | 1.2.18 | MIT |
| [`@radix-ui/react-select`](https://www.npmjs.com/package/@radix-ui/react-select/v/2.3.7) | 2.3.7 | MIT |
| [`@radix-ui/react-slot`](https://www.npmjs.com/package/@radix-ui/react-slot/v/1.3.3) | 1.3.3 | MIT |
| [`@radix-ui/react-tabs`](https://www.npmjs.com/package/@radix-ui/react-tabs/v/1.1.21) | 1.1.21 | MIT |
| [`@radix-ui/react-toast`](https://www.npmjs.com/package/@radix-ui/react-toast/v/1.2.23) | 1.2.23 | MIT |
| [`@radix-ui/react-toggle`](https://www.npmjs.com/package/@radix-ui/react-toggle/v/1.1.18) | 1.1.18 | MIT |
| [`@radix-ui/react-toggle-group`](https://www.npmjs.com/package/@radix-ui/react-toggle-group/v/1.1.19) | 1.1.19 | MIT |
| [`@radix-ui/react-tooltip`](https://www.npmjs.com/package/@radix-ui/react-tooltip/v/1.2.16) | 1.2.16 | MIT |
| [`@radix-ui/react-use-callback-ref`](https://www.npmjs.com/package/@radix-ui/react-use-callback-ref/v/1.1.4) | 1.1.4 | MIT |
| [`@radix-ui/react-use-controllable-state`](https://www.npmjs.com/package/@radix-ui/react-use-controllable-state/v/1.2.6) | 1.2.6 | MIT |
| [`@radix-ui/react-use-effect-event`](https://www.npmjs.com/package/@radix-ui/react-use-effect-event/v/0.0.5) | 0.0.5 | MIT |
| [`@radix-ui/react-use-is-hydrated`](https://www.npmjs.com/package/@radix-ui/react-use-is-hydrated/v/0.1.3) | 0.1.3 | MIT |
| [`@radix-ui/react-use-layout-effect`](https://www.npmjs.com/package/@radix-ui/react-use-layout-effect/v/1.1.4) | 1.1.4 | MIT |
| [`@radix-ui/react-use-previous`](https://www.npmjs.com/package/@radix-ui/react-use-previous/v/1.1.4) | 1.1.4 | MIT |
| [`@radix-ui/react-use-size`](https://www.npmjs.com/package/@radix-ui/react-use-size/v/1.1.4) | 1.1.4 | MIT |
| [`@radix-ui/react-visually-hidden`](https://www.npmjs.com/package/@radix-ui/react-visually-hidden/v/1.2.11) | 1.2.11 | MIT |
| [`@tiptap/core`](https://www.npmjs.com/package/@tiptap/core/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-blockquote`](https://www.npmjs.com/package/@tiptap/extension-blockquote/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-bold`](https://www.npmjs.com/package/@tiptap/extension-bold/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-code`](https://www.npmjs.com/package/@tiptap/extension-code/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-code-block`](https://www.npmjs.com/package/@tiptap/extension-code-block/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-document`](https://www.npmjs.com/package/@tiptap/extension-document/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-hard-break`](https://www.npmjs.com/package/@tiptap/extension-hard-break/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-heading`](https://www.npmjs.com/package/@tiptap/extension-heading/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-horizontal-rule`](https://www.npmjs.com/package/@tiptap/extension-horizontal-rule/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-italic`](https://www.npmjs.com/package/@tiptap/extension-italic/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-link`](https://www.npmjs.com/package/@tiptap/extension-link/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-list`](https://www.npmjs.com/package/@tiptap/extension-list/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-paragraph`](https://www.npmjs.com/package/@tiptap/extension-paragraph/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-strike`](https://www.npmjs.com/package/@tiptap/extension-strike/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-text`](https://www.npmjs.com/package/@tiptap/extension-text/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extension-underline`](https://www.npmjs.com/package/@tiptap/extension-underline/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/extensions`](https://www.npmjs.com/package/@tiptap/extensions/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/markdown`](https://www.npmjs.com/package/@tiptap/markdown/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/react`](https://www.npmjs.com/package/@tiptap/react/v/3.32.2) | 3.32.2 | MIT |
| [`@tiptap/starter-kit`](https://www.npmjs.com/package/@tiptap/starter-kit/v/3.32.2) | 3.32.2 | MIT |
| [`@ungap/structured-clone`](https://www.npmjs.com/package/@ungap/structured-clone/v/1.4.0) | 1.4.0 | ISC |
| [`@xterm/addon-fit`](https://www.npmjs.com/package/@xterm/addon-fit/v/0.11.0) | 0.11.0 | MIT |
| [`@xterm/xterm`](https://www.npmjs.com/package/@xterm/xterm/v/6.0.0) | 6.0.0 | MIT |
| [`@xyflow/react`](https://www.npmjs.com/package/@xyflow/react/v/12.8.4) | 12.8.4 | MIT |
| [`@xyflow/system`](https://www.npmjs.com/package/@xyflow/system/v/0.0.68) | 0.0.68 | MIT |
| [`aria-hidden`](https://www.npmjs.com/package/aria-hidden/v/1.2.6) | 1.2.6 | MIT |
| [`bail`](https://www.npmjs.com/package/bail/v/2.0.2) | 2.0.2 | MIT |
| [`ccount`](https://www.npmjs.com/package/ccount/v/2.0.1) | 2.0.1 | MIT |
| [`classcat`](https://www.npmjs.com/package/classcat/v/5.0.5) | 5.0.5 | MIT |
| [`comma-separated-tokens`](https://www.npmjs.com/package/comma-separated-tokens/v/2.0.3) | 2.0.3 | MIT |
| [`d3-color`](https://www.npmjs.com/package/d3-color/v/3.1.1) | 3.1.1 | ISC |
| [`d3-dispatch`](https://www.npmjs.com/package/d3-dispatch/v/3.0.2) | 3.0.2 | ISC |
| [`d3-drag`](https://www.npmjs.com/package/d3-drag/v/3.0.1) | 3.0.1 | ISC |
| [`d3-ease`](https://www.npmjs.com/package/d3-ease/v/3.0.2) | 3.0.2 | BSD-3-Clause |
| [`d3-interpolate`](https://www.npmjs.com/package/d3-interpolate/v/3.0.2) | 3.0.2 | ISC |
| [`d3-selection`](https://www.npmjs.com/package/d3-selection/v/3.0.1) | 3.0.1 | ISC |
| [`d3-timer`](https://www.npmjs.com/package/d3-timer/v/3.0.2) | 3.0.2 | ISC |
| [`d3-transition`](https://www.npmjs.com/package/d3-transition/v/3.0.2) | 3.0.2 | ISC |
| [`d3-zoom`](https://www.npmjs.com/package/d3-zoom/v/3.0.1) | 3.0.1 | ISC |
| [`decode-named-character-reference`](https://www.npmjs.com/package/decode-named-character-reference/v/1.3.0) | 1.3.0 | MIT |
| [`escape-string-regexp`](https://www.npmjs.com/package/escape-string-regexp/v/5.0.0) | 5.0.0 | MIT |
| [`estree-util-is-identifier-name`](https://www.npmjs.com/package/estree-util-is-identifier-name/v/3.0.0) | 3.0.0 | MIT |
| [`extend`](https://www.npmjs.com/package/extend/v/3.0.2) | 3.0.2 | MIT |
| [`fast-equals`](https://www.npmjs.com/package/fast-equals/v/5.4.8) | 5.4.8 | MIT |
| [`framer-motion`](https://www.npmjs.com/package/framer-motion/v/12.43.0) | 12.43.0 | MIT |
| [`get-nonce`](https://www.npmjs.com/package/get-nonce/v/1.0.1) | 1.0.1 | MIT |
| [`hast-util-to-jsx-runtime`](https://www.npmjs.com/package/hast-util-to-jsx-runtime/v/2.3.6) | 2.3.6 | MIT |
| [`hast-util-whitespace`](https://www.npmjs.com/package/hast-util-whitespace/v/3.0.0) | 3.0.0 | MIT |
| [`html-url-attributes`](https://www.npmjs.com/package/html-url-attributes/v/3.0.1) | 3.0.1 | MIT |
| [`inline-style-parser`](https://www.npmjs.com/package/inline-style-parser/v/0.2.7) | 0.2.7 | MIT |
| [`is-plain-obj`](https://www.npmjs.com/package/is-plain-obj/v/4.1.0) | 4.1.0 | MIT |
| [`linkifyjs`](https://www.npmjs.com/package/linkifyjs/v/4.4.0) | 4.4.0 | MIT |
| [`longest-streak`](https://www.npmjs.com/package/longest-streak/v/3.1.0) | 3.1.0 | MIT |
| [`markdown-table`](https://www.npmjs.com/package/markdown-table/v/3.0.4) | 3.0.4 | MIT |
| [`marked`](https://www.npmjs.com/package/marked/v/17.0.6) | 17.0.6 | MIT |
| [`mdast-util-find-and-replace`](https://www.npmjs.com/package/mdast-util-find-and-replace/v/3.0.2) | 3.0.2 | MIT |
| [`mdast-util-from-markdown`](https://www.npmjs.com/package/mdast-util-from-markdown/v/2.0.3) | 2.0.3 | MIT |
| [`mdast-util-gfm`](https://www.npmjs.com/package/mdast-util-gfm/v/3.1.0) | 3.1.0 | MIT |
| [`mdast-util-gfm-autolink-literal`](https://www.npmjs.com/package/mdast-util-gfm-autolink-literal/v/2.0.1) | 2.0.1 | MIT |
| [`mdast-util-gfm-footnote`](https://www.npmjs.com/package/mdast-util-gfm-footnote/v/2.1.0) | 2.1.0 | MIT |
| [`mdast-util-gfm-strikethrough`](https://www.npmjs.com/package/mdast-util-gfm-strikethrough/v/2.0.0) | 2.0.0 | MIT |
| [`mdast-util-gfm-table`](https://www.npmjs.com/package/mdast-util-gfm-table/v/2.0.0) | 2.0.0 | MIT |
| [`mdast-util-gfm-task-list-item`](https://www.npmjs.com/package/mdast-util-gfm-task-list-item/v/2.0.0) | 2.0.0 | MIT |
| [`mdast-util-phrasing`](https://www.npmjs.com/package/mdast-util-phrasing/v/4.1.0) | 4.1.0 | MIT |
| [`mdast-util-to-hast`](https://www.npmjs.com/package/mdast-util-to-hast/v/13.2.1) | 13.2.1 | MIT |
| [`mdast-util-to-markdown`](https://www.npmjs.com/package/mdast-util-to-markdown/v/2.1.2) | 2.1.2 | MIT |
| [`mdast-util-to-string`](https://www.npmjs.com/package/mdast-util-to-string/v/4.0.0) | 4.0.0 | MIT |
| [`micromark`](https://www.npmjs.com/package/micromark/v/4.0.2) | 4.0.2 | MIT |
| [`micromark-core-commonmark`](https://www.npmjs.com/package/micromark-core-commonmark/v/2.0.3) | 2.0.3 | MIT |
| [`micromark-extension-gfm`](https://www.npmjs.com/package/micromark-extension-gfm/v/3.0.0) | 3.0.0 | MIT |
| [`micromark-extension-gfm-autolink-literal`](https://www.npmjs.com/package/micromark-extension-gfm-autolink-literal/v/2.1.0) | 2.1.0 | MIT |
| [`micromark-extension-gfm-footnote`](https://www.npmjs.com/package/micromark-extension-gfm-footnote/v/2.1.0) | 2.1.0 | MIT |
| [`micromark-extension-gfm-strikethrough`](https://www.npmjs.com/package/micromark-extension-gfm-strikethrough/v/2.1.0) | 2.1.0 | MIT |
| [`micromark-extension-gfm-table`](https://www.npmjs.com/package/micromark-extension-gfm-table/v/2.1.2) | 2.1.2 | MIT |
| [`micromark-extension-gfm-task-list-item`](https://www.npmjs.com/package/micromark-extension-gfm-task-list-item/v/2.1.0) | 2.1.0 | MIT |
| [`micromark-factory-destination`](https://www.npmjs.com/package/micromark-factory-destination/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-factory-label`](https://www.npmjs.com/package/micromark-factory-label/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-factory-space`](https://www.npmjs.com/package/micromark-factory-space/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-factory-title`](https://www.npmjs.com/package/micromark-factory-title/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-factory-whitespace`](https://www.npmjs.com/package/micromark-factory-whitespace/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-util-character`](https://www.npmjs.com/package/micromark-util-character/v/2.1.1) | 2.1.1 | MIT |
| [`micromark-util-chunked`](https://www.npmjs.com/package/micromark-util-chunked/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-util-classify-character`](https://www.npmjs.com/package/micromark-util-classify-character/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-util-combine-extensions`](https://www.npmjs.com/package/micromark-util-combine-extensions/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-util-decode-numeric-character-reference`](https://www.npmjs.com/package/micromark-util-decode-numeric-character-reference/v/2.0.2) | 2.0.2 | MIT |
| [`micromark-util-decode-string`](https://www.npmjs.com/package/micromark-util-decode-string/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-util-html-tag-name`](https://www.npmjs.com/package/micromark-util-html-tag-name/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-util-normalize-identifier`](https://www.npmjs.com/package/micromark-util-normalize-identifier/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-util-resolve-all`](https://www.npmjs.com/package/micromark-util-resolve-all/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-util-sanitize-uri`](https://www.npmjs.com/package/micromark-util-sanitize-uri/v/2.0.1) | 2.0.1 | MIT |
| [`micromark-util-subtokenize`](https://www.npmjs.com/package/micromark-util-subtokenize/v/2.1.0) | 2.1.0 | MIT |
| [`motion`](https://www.npmjs.com/package/motion/v/12.43.0) | 12.43.0 | MIT |
| [`motion-dom`](https://www.npmjs.com/package/motion-dom/v/12.43.0) | 12.43.0 | MIT |
| [`motion-utils`](https://www.npmjs.com/package/motion-utils/v/12.39.0) | 12.39.0 | MIT |
| [`orderedmap`](https://www.npmjs.com/package/orderedmap/v/2.1.1) | 2.1.1 | MIT |
| [`property-information`](https://www.npmjs.com/package/property-information/v/7.2.0) | 7.2.0 | MIT |
| [`prosemirror-commands`](https://www.npmjs.com/package/prosemirror-commands/v/1.7.3) | 1.7.3 | MIT |
| [`prosemirror-dropcursor`](https://www.npmjs.com/package/prosemirror-dropcursor/v/1.8.4) | 1.8.4 | MIT |
| [`prosemirror-gapcursor`](https://www.npmjs.com/package/prosemirror-gapcursor/v/1.4.1) | 1.4.1 | MIT |
| [`prosemirror-history`](https://www.npmjs.com/package/prosemirror-history/v/1.5.3) | 1.5.3 | MIT |
| [`prosemirror-keymap`](https://www.npmjs.com/package/prosemirror-keymap/v/1.2.3) | 1.2.3 | MIT |
| [`prosemirror-model`](https://www.npmjs.com/package/prosemirror-model/v/1.26.0) | 1.26.0 | MIT |
| [`prosemirror-schema-list`](https://www.npmjs.com/package/prosemirror-schema-list/v/1.6.1) | 1.6.1 | MIT |
| [`prosemirror-state`](https://www.npmjs.com/package/prosemirror-state/v/1.4.4) | 1.4.4 | MIT |
| [`prosemirror-transform`](https://www.npmjs.com/package/prosemirror-transform/v/1.14.0) | 1.14.0 | MIT |
| [`prosemirror-view`](https://www.npmjs.com/package/prosemirror-view/v/1.46.0) | 1.46.0 | MIT |
| [`radix-ui`](https://www.npmjs.com/package/radix-ui/v/1.6.7) | 1.6.7 | MIT |
| [`react`](https://www.npmjs.com/package/react/v/18.3.1) | 18.3.1 | MIT |
| [`react-dom`](https://www.npmjs.com/package/react-dom/v/18.3.1) | 18.3.1 | MIT |
| [`react-markdown`](https://www.npmjs.com/package/react-markdown/v/10.1.0) | 10.1.0 | MIT |
| [`react-remove-scroll`](https://www.npmjs.com/package/react-remove-scroll/v/2.7.2) | 2.7.2 | MIT |
| [`react-remove-scroll-bar`](https://www.npmjs.com/package/react-remove-scroll-bar/v/2.3.8) | 2.3.8 | MIT |
| [`react-style-singleton`](https://www.npmjs.com/package/react-style-singleton/v/2.2.3) | 2.2.3 | MIT |
| [`remark-gfm`](https://www.npmjs.com/package/remark-gfm/v/4.0.1) | 4.0.1 | MIT |
| [`remark-parse`](https://www.npmjs.com/package/remark-parse/v/11.0.0) | 11.0.0 | MIT |
| [`remark-rehype`](https://www.npmjs.com/package/remark-rehype/v/11.1.2) | 11.1.2 | MIT |
| [`rope-sequence`](https://www.npmjs.com/package/rope-sequence/v/1.3.4) | 1.3.4 | MIT |
| [`scheduler`](https://www.npmjs.com/package/scheduler/v/0.23.2) | 0.23.2 | MIT |
| [`space-separated-tokens`](https://www.npmjs.com/package/space-separated-tokens/v/2.0.2) | 2.0.2 | MIT |
| [`style-to-js`](https://www.npmjs.com/package/style-to-js/v/1.1.21) | 1.1.21 | MIT |
| [`style-to-object`](https://www.npmjs.com/package/style-to-object/v/1.0.14) | 1.0.14 | MIT |
| [`trim-lines`](https://www.npmjs.com/package/trim-lines/v/3.0.1) | 3.0.1 | MIT |
| [`trough`](https://www.npmjs.com/package/trough/v/2.2.0) | 2.2.0 | MIT |
| [`tslib`](https://www.npmjs.com/package/tslib/v/2.8.1) | 2.8.1 | 0BSD |
| [`unified`](https://www.npmjs.com/package/unified/v/11.0.5) | 11.0.5 | MIT |
| [`unist-util-is`](https://www.npmjs.com/package/unist-util-is/v/6.0.1) | 6.0.1 | MIT |
| [`unist-util-position`](https://www.npmjs.com/package/unist-util-position/v/5.0.0) | 5.0.0 | MIT |
| [`unist-util-stringify-position`](https://www.npmjs.com/package/unist-util-stringify-position/v/4.0.0) | 4.0.0 | MIT |
| [`unist-util-visit`](https://www.npmjs.com/package/unist-util-visit/v/5.1.0) | 5.1.0 | MIT |
| [`unist-util-visit-parents`](https://www.npmjs.com/package/unist-util-visit-parents/v/6.0.2) | 6.0.2 | MIT |
| [`use-callback-ref`](https://www.npmjs.com/package/use-callback-ref/v/1.3.3) | 1.3.3 | MIT |
| [`use-sidecar`](https://www.npmjs.com/package/use-sidecar/v/1.1.3) | 1.1.3 | MIT |
| [`use-sync-external-store`](https://www.npmjs.com/package/use-sync-external-store/v/1.7.0) | 1.7.0 | MIT |
| [`vfile`](https://www.npmjs.com/package/vfile/v/6.0.3) | 6.0.3 | MIT |
| [`vfile-message`](https://www.npmjs.com/package/vfile-message/v/4.0.3) | 4.0.3 | MIT |
| [`w3c-keyname`](https://www.npmjs.com/package/w3c-keyname/v/2.2.8) | 2.2.8 | MIT |
| [`zustand`](https://www.npmjs.com/package/zustand/v/4.5.7) | 4.5.7 | MIT |

## 桌面端和本地服务 · Desktop and local service packages

| 包 · Package | 版本 · Version | 许可 · License |
| --- | --- | --- |
| [`@noble/ciphers`](https://www.npmjs.com/package/@noble/ciphers/v/2.5.0) | 2.5.0 | MIT |
| [`@noble/curves`](https://www.npmjs.com/package/@noble/curves/v/2.5.2) | 2.5.2 | MIT |
| [`@noble/hashes`](https://www.npmjs.com/package/@noble/hashes/v/2.5.1) | 2.5.1 | MIT |
| [`argparse`](https://www.npmjs.com/package/argparse/v/2.0.1) | 2.0.1 | Python-2.0 |
| [`js-yaml`](https://www.npmjs.com/package/js-yaml/v/4.3.2) | 4.3.2 | MIT |
| [`sherpa-onnx-darwin-arm64`](https://www.npmjs.com/package/sherpa-onnx-darwin-arm64/v/1.13.8) | 1.13.8 | Apache-2.0 |
| [`sherpa-onnx-node`](https://www.npmjs.com/package/sherpa-onnx-node/v/1.13.8) | 1.13.8 | Apache-2.0 |
| [`sherpa-onnx-win-x64`](https://www.npmjs.com/package/sherpa-onnx-win-x64/v/1.13.8) | 1.13.8 | Apache-2.0 |

## 引擎的依赖 · Engine packages

安装后每个包保留自己的文件和许可。平台专用的包按 macOS 列出，Windows 版换成同名的 `win32-x64` 包，许可相同；其中 `@img/sharp-win32-x64` 自带 libvips，许可是 Apache-2.0 AND LGPL-3.0-or-later。

Each package keeps its own files and license when installed. Platform packages are listed for macOS; Windows has the `win32-x64` ones under the same licenses, where `@img/sharp-win32-x64` includes libvips (Apache-2.0 AND LGPL-3.0-or-later).

<!-- engine packages -->
| 包 · Package | 版本 · Version | 许可 · License |
| --- | --- | --- |
| [`@anthropic-ai/sdk`](https://www.npmjs.com/package/@anthropic-ai/sdk/v/0.129.0) | 0.129.0 | MIT |
| [`@aws-sdk/client-bedrock-runtime`](https://www.npmjs.com/package/@aws-sdk/client-bedrock-runtime/v/3.1127.0) | 3.1127.0 | Apache-2.0 |
| [`@aws-sdk/core`](https://www.npmjs.com/package/@aws-sdk/core/v/3.978.1) | 3.978.1 | Apache-2.0 |
| [`@aws-sdk/credential-provider-env`](https://www.npmjs.com/package/@aws-sdk/credential-provider-env/v/3.972.72) | 3.972.72 | Apache-2.0 |
| [`@aws-sdk/credential-provider-http`](https://www.npmjs.com/package/@aws-sdk/credential-provider-http/v/3.972.74) | 3.972.74 | Apache-2.0 |
| [`@aws-sdk/credential-provider-ini`](https://www.npmjs.com/package/@aws-sdk/credential-provider-ini/v/3.973.17) | 3.973.17 | Apache-2.0 |
| [`@aws-sdk/credential-provider-login`](https://www.npmjs.com/package/@aws-sdk/credential-provider-login/v/3.972.79) | 3.972.79 | Apache-2.0 |
| [`@aws-sdk/credential-provider-node`](https://www.npmjs.com/package/@aws-sdk/credential-provider-node/v/3.972.84) | 3.972.84 | Apache-2.0 |
| [`@aws-sdk/credential-provider-process`](https://www.npmjs.com/package/@aws-sdk/credential-provider-process/v/3.972.72) | 3.972.72 | Apache-2.0 |
| [`@aws-sdk/credential-provider-sso`](https://www.npmjs.com/package/@aws-sdk/credential-provider-sso/v/3.973.16) | 3.973.16 | Apache-2.0 |
| [`@aws-sdk/credential-provider-web-identity`](https://www.npmjs.com/package/@aws-sdk/credential-provider-web-identity/v/3.972.78) | 3.972.78 | Apache-2.0 |
| [`@aws-sdk/eventstream-handler-node`](https://www.npmjs.com/package/@aws-sdk/eventstream-handler-node/v/3.972.35) | 3.972.35 | Apache-2.0 |
| [`@aws-sdk/middleware-eventstream`](https://www.npmjs.com/package/@aws-sdk/middleware-eventstream/v/3.972.30) | 3.972.30 | Apache-2.0 |
| [`@aws-sdk/middleware-websocket`](https://www.npmjs.com/package/@aws-sdk/middleware-websocket/v/3.972.54) | 3.972.54 | Apache-2.0 |
| [`@aws-sdk/nested-clients`](https://www.npmjs.com/package/@aws-sdk/nested-clients/v/3.997.46) | 3.997.46 | Apache-2.0 |
| [`@aws-sdk/signature-v4-multi-region`](https://www.npmjs.com/package/@aws-sdk/signature-v4-multi-region/v/3.996.47) | 3.996.47 | Apache-2.0 |
| [`@aws-sdk/token-providers`](https://www.npmjs.com/package/@aws-sdk/token-providers/v/3.1127.0) | 3.1127.0 | Apache-2.0 |
| [`@aws-sdk/token-providers`](https://www.npmjs.com/package/@aws-sdk/token-providers/v/3.1138.0) | 3.1138.0 | Apache-2.0 |
| [`@aws-sdk/types`](https://www.npmjs.com/package/@aws-sdk/types/v/3.974.6) | 3.974.6 | Apache-2.0 |
| [`@aws-sdk/xml-builder`](https://www.npmjs.com/package/@aws-sdk/xml-builder/v/3.972.41) | 3.972.41 | Apache-2.0 |
| [`@aws/lambda-invoke-store`](https://www.npmjs.com/package/@aws/lambda-invoke-store/v/0.3.0) | 0.3.0 | Apache-2.0 |
| [`@babel/code-frame`](https://www.npmjs.com/package/@babel/code-frame/v/7.29.7) | 7.29.7 | MIT |
| [`@babel/helper-validator-identifier`](https://www.npmjs.com/package/@babel/helper-validator-identifier/v/7.29.7) | 7.29.7 | MIT |
| [`@babel/runtime`](https://www.npmjs.com/package/@babel/runtime/v/7.29.7) | 7.29.7 | MIT |
| [`@deepseek-ai/libreoffice-kit`](https://www.npmjs.com/package/@deepseek-ai/libreoffice-kit/v/0.2.3) | 0.2.3 | MPL-2.0 |
| [`@deepseek-ai/libreoffice-kit-darwin-arm64`](https://www.npmjs.com/package/@deepseek-ai/libreoffice-kit-darwin-arm64/v/0.2.3) | 0.2.3 | MPL-2.0 |
| [`@earendil-works/pi-ai`](https://www.npmjs.com/package/@earendil-works/pi-ai/v/1.3.0) | 1.3.0 | MIT |
| [`@earendil-works/pi-telemetry`](https://www.npmjs.com/package/@earendil-works/pi-telemetry/v/1.3.0) | 1.3.0 | MIT |
| [`@eslint-community/regexpp`](https://www.npmjs.com/package/@eslint-community/regexpp/v/4.12.2) | 4.12.2 | MIT |
| [`@google/genai`](https://www.npmjs.com/package/@google/genai/v/2.21.0) | 2.21.0 | Apache-2.0 |
| [`@img/colour`](https://www.npmjs.com/package/@img/colour/v/1.1.0) | 1.1.0 | MIT |
| [`@img/sharp-darwin-arm64`](https://www.npmjs.com/package/@img/sharp-darwin-arm64/v/0.35.5) | 0.35.5 | Apache-2.0 |
| [`@img/sharp-libvips-darwin-arm64`](https://www.npmjs.com/package/@img/sharp-libvips-darwin-arm64/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later |
| [`@joplin/turndown-plugin-gfm`](https://www.npmjs.com/package/@joplin/turndown-plugin-gfm/v/1.0.67) | 1.0.67 | MIT |
| [`@js-temporal/polyfill`](https://www.npmjs.com/package/@js-temporal/polyfill/v/0.5.1) | 0.5.1 | ISC |
| [`@keyv/serialize`](https://www.npmjs.com/package/@keyv/serialize/v/1.1.1) | 1.1.1 | MIT |
| [`@koromix/koffi-darwin-arm64`](https://www.npmjs.com/package/@koromix/koffi-darwin-arm64/v/3.1.1) | 3.1.1 | MIT |
| [`@mixmark-io/domino`](https://www.npmjs.com/package/@mixmark-io/domino/v/2.2.0) | 2.2.0 | BSD-2-Clause |
| [`@modelcontextprotocol/client`](https://www.npmjs.com/package/@modelcontextprotocol/client/v/2.2.0) | 2.2.0 | MIT |
| [`@modelcontextprotocol/core`](https://www.npmjs.com/package/@modelcontextprotocol/core/v/2.2.0) | 2.2.0 | MIT |
| [`@opentelemetry/api`](https://www.npmjs.com/package/@opentelemetry/api/v/1.9.1) | 1.9.1 | Apache-2.0 |
| [`@opentelemetry/api-logs`](https://www.npmjs.com/package/@opentelemetry/api-logs/v/0.222.0) | 0.222.0 | Apache-2.0 |
| [`@opentelemetry/core`](https://www.npmjs.com/package/@opentelemetry/core/v/2.11.0) | 2.11.0 | Apache-2.0 |
| [`@opentelemetry/otlp-exporter-base`](https://www.npmjs.com/package/@opentelemetry/otlp-exporter-base/v/0.222.0) | 0.222.0 | Apache-2.0 |
| [`@opentelemetry/otlp-transformer`](https://www.npmjs.com/package/@opentelemetry/otlp-transformer/v/0.222.0) | 0.222.0 | Apache-2.0 |
| [`@opentelemetry/resources`](https://www.npmjs.com/package/@opentelemetry/resources/v/2.11.0) | 2.11.0 | Apache-2.0 |
| [`@opentelemetry/sdk-logs`](https://www.npmjs.com/package/@opentelemetry/sdk-logs/v/0.222.0) | 0.222.0 | Apache-2.0 |
| [`@opentelemetry/sdk-metrics`](https://www.npmjs.com/package/@opentelemetry/sdk-metrics/v/2.11.0) | 2.11.0 | Apache-2.0 |
| [`@opentelemetry/sdk-trace`](https://www.npmjs.com/package/@opentelemetry/sdk-trace/v/2.11.0) | 2.11.0 | Apache-2.0 |
| [`@opentelemetry/semantic-conventions`](https://www.npmjs.com/package/@opentelemetry/semantic-conventions/v/1.43.0) | 1.43.0 | Apache-2.0 |
| [`@protobufjs/aspromise`](https://www.npmjs.com/package/@protobufjs/aspromise/v/1.1.2) | 1.1.2 | BSD-3-Clause |
| [`@protobufjs/base64`](https://www.npmjs.com/package/@protobufjs/base64/v/1.1.2) | 1.1.2 | BSD-3-Clause |
| [`@protobufjs/codegen`](https://www.npmjs.com/package/@protobufjs/codegen/v/2.0.5) | 2.0.5 | BSD-3-Clause |
| [`@protobufjs/eventemitter`](https://www.npmjs.com/package/@protobufjs/eventemitter/v/1.1.1) | 1.1.1 | BSD-3-Clause |
| [`@protobufjs/fetch`](https://www.npmjs.com/package/@protobufjs/fetch/v/1.1.1) | 1.1.1 | BSD-3-Clause |
| [`@protobufjs/float`](https://www.npmjs.com/package/@protobufjs/float/v/1.0.2) | 1.0.2 | BSD-3-Clause |
| [`@protobufjs/path`](https://www.npmjs.com/package/@protobufjs/path/v/1.1.2) | 1.1.2 | BSD-3-Clause |
| [`@protobufjs/pool`](https://www.npmjs.com/package/@protobufjs/pool/v/1.1.0) | 1.1.0 | BSD-3-Clause |
| [`@protobufjs/utf8`](https://www.npmjs.com/package/@protobufjs/utf8/v/1.1.1) | 1.1.1 | BSD-3-Clause |
| [`@sec-ant/readable-stream`](https://www.npmjs.com/package/@sec-ant/readable-stream/v/0.4.1) | 0.4.1 | MIT |
| [`@sindresorhus/is`](https://www.npmjs.com/package/@sindresorhus/is/v/7.2.0) | 7.2.0 | MIT |
| [`@sindresorhus/merge-streams`](https://www.npmjs.com/package/@sindresorhus/merge-streams/v/4.0.0) | 4.0.0 | MIT |
| [`@smithy/core`](https://www.npmjs.com/package/@smithy/core/v/3.35.0) | 3.35.0 | Apache-2.0 |
| [`@smithy/credential-provider-imds`](https://www.npmjs.com/package/@smithy/credential-provider-imds/v/4.5.2) | 4.5.2 | Apache-2.0 |
| [`@smithy/fetch-http-handler`](https://www.npmjs.com/package/@smithy/fetch-http-handler/v/5.8.0) | 5.8.0 | Apache-2.0 |
| [`@smithy/node-http-handler`](https://www.npmjs.com/package/@smithy/node-http-handler/v/4.12.1) | 4.12.1 | Apache-2.0 |
| [`@smithy/signature-v4`](https://www.npmjs.com/package/@smithy/signature-v4/v/5.7.4) | 5.7.4 | Apache-2.0 |
| [`@smithy/types`](https://www.npmjs.com/package/@smithy/types/v/4.19.0) | 4.19.0 | Apache-2.0 |
| [`@stablelib/base64`](https://www.npmjs.com/package/@stablelib/base64/v/1.0.1) | 1.0.1 | MIT |
| [`@standard-schema/spec`](https://www.npmjs.com/package/@standard-schema/spec/v/1.1.0) | 1.1.0 | MIT |
| [`@swc/helpers`](https://www.npmjs.com/package/@swc/helpers/v/0.5.23) | 0.5.23 | Apache-2.0 |
| [`@types/http-cache-semantics`](https://www.npmjs.com/package/@types/http-cache-semantics/v/4.2.0) | 4.2.0 | MIT |
| [`@types/node`](https://www.npmjs.com/package/@types/node/v/22.20.1) | 22.20.1 | MIT |
| [`@types/retry`](https://www.npmjs.com/package/@types/retry/v/0.12.0) | 0.12.0 | MIT |
| [`@vscode/ripgrep`](https://www.npmjs.com/package/@vscode/ripgrep/v/1.18.0) | 1.18.0 | MIT |
| [`@vscode/ripgrep-darwin-arm64`](https://www.npmjs.com/package/@vscode/ripgrep-darwin-arm64/v/1.18.0) | 1.18.0 | MIT |
| [`@xterm/addon-serialize`](https://www.npmjs.com/package/@xterm/addon-serialize/v/0.14.0) | 0.14.0 | MIT |
| [`@xterm/headless`](https://www.npmjs.com/package/@xterm/headless/v/6.0.0) | 6.0.0 | MIT |
| [`acorn`](https://www.npmjs.com/package/acorn/v/8.18.0) | 8.18.0 | MIT |
| [`acorn-walk`](https://www.npmjs.com/package/acorn-walk/v/8.3.5) | 8.3.5 | MIT |
| [`agent-base`](https://www.npmjs.com/package/agent-base/v/7.1.4) | 7.1.4 | MIT |
| [`agent-base`](https://www.npmjs.com/package/agent-base/v/9.0.0) | 9.0.0 | MIT |
| [`ajv`](https://www.npmjs.com/package/ajv/v/8.20.0) | 8.20.0 | MIT |
| [`argparse`](https://www.npmjs.com/package/argparse/v/2.0.1) | 2.0.1 | Python-2.0 |
| [`base64-js`](https://www.npmjs.com/package/base64-js/v/1.5.1) | 1.5.1 | MIT |
| [`bignumber.js`](https://www.npmjs.com/package/bignumber.js/v/9.3.1) | 9.3.1 | MIT |
| [`birpc`](https://www.npmjs.com/package/birpc/v/4.2.0) | 4.2.0 | MIT |
| [`bowser`](https://www.npmjs.com/package/bowser/v/2.14.1) | 2.14.1 | MIT |
| [`brotli`](https://www.npmjs.com/package/brotli/v/1.3.3) | 1.3.3 | MIT |
| [`buffer-equal-constant-time`](https://www.npmjs.com/package/buffer-equal-constant-time/v/1.0.1) | 1.0.1 | BSD-3-Clause |
| [`byte-counter`](https://www.npmjs.com/package/byte-counter/v/0.1.0) | 0.1.0 | MIT |
| [`bytes`](https://www.npmjs.com/package/bytes/v/3.1.2) | 3.1.2 | MIT |
| [`cacheable-lookup`](https://www.npmjs.com/package/cacheable-lookup/v/7.0.0) | 7.0.0 | MIT |
| [`cacheable-request`](https://www.npmjs.com/package/cacheable-request/v/13.0.19) | 13.0.19 | MIT |
| [`chokidar`](https://www.npmjs.com/package/chokidar/v/5.0.0) | 5.0.0 | MIT |
| [`clone`](https://www.npmjs.com/package/clone/v/2.1.2) | 2.1.2 | MIT |
| [`compressible`](https://www.npmjs.com/package/compressible/v/2.0.18) | 2.0.18 | MIT |
| [`compression`](https://www.npmjs.com/package/compression/v/1.8.2) | 1.8.2 | MIT |
| [`content-type`](https://www.npmjs.com/package/content-type/v/2.1.0) | 2.1.0 | MIT |
| [`cross-spawn`](https://www.npmjs.com/package/cross-spawn/v/7.0.6) | 7.0.6 | MIT |
| [`data-uri-to-buffer`](https://www.npmjs.com/package/data-uri-to-buffer/v/4.0.1) | 4.0.1 | MIT |
| [`debug`](https://www.npmjs.com/package/debug/v/2.6.9) | 2.6.9 | MIT |
| [`debug`](https://www.npmjs.com/package/debug/v/4.4.3) | 4.4.3 | MIT |
| [`decompress-response`](https://www.npmjs.com/package/decompress-response/v/10.0.0) | 10.0.0 | MIT |
| [`destroy`](https://www.npmjs.com/package/destroy/v/1.2.0) | 1.2.0 | MIT |
| [`detect-libc`](https://www.npmjs.com/package/detect-libc/v/2.1.2) | 2.1.2 | Apache-2.0 |
| [`dfa`](https://www.npmjs.com/package/dfa/v/1.2.0) | 1.2.0 | MIT |
| [`diff`](https://www.npmjs.com/package/diff/v/9.0.0) | 9.0.0 | BSD-3-Clause |
| [`ecdsa-sig-formatter`](https://www.npmjs.com/package/ecdsa-sig-formatter/v/1.0.11) | 1.0.11 | Apache-2.0 |
| [`eventsource`](https://www.npmjs.com/package/eventsource/v/3.0.7) | 3.0.7 | MIT |
| [`eventsource-parser`](https://www.npmjs.com/package/eventsource-parser/v/3.1.0) | 3.1.0 | MIT |
| [`execa`](https://www.npmjs.com/package/execa/v/10.0.1) | 10.0.1 | MIT |
| [`extend`](https://www.npmjs.com/package/extend/v/3.0.2) | 3.0.2 | MIT |
| [`fast-deep-equal`](https://www.npmjs.com/package/fast-deep-equal/v/3.1.3) | 3.1.3 | MIT |
| [`fast-sha256`](https://www.npmjs.com/package/fast-sha256/v/1.3.0) | 1.3.0 | Unlicense |
| [`fast-uri`](https://www.npmjs.com/package/fast-uri/v/3.1.8) | 3.1.8 | BSD-3-Clause |
| [`fetch-blob`](https://www.npmjs.com/package/fetch-blob/v/3.2.0) | 3.2.0 | MIT |
| [`fflate`](https://www.npmjs.com/package/fflate/v/0.8.2) | 0.8.2 | MIT |
| [`fflate`](https://www.npmjs.com/package/fflate/v/0.8.3) | 0.8.3 | MIT |
| [`figures`](https://www.npmjs.com/package/figures/v/6.1.0) | 6.1.0 | MIT |
| [`fontkit`](https://www.npmjs.com/package/fontkit/v/2.0.4) | 2.0.4 | MIT |
| [`form-data-encoder`](https://www.npmjs.com/package/form-data-encoder/v/4.1.0) | 4.1.0 | MIT |
| [`formdata-polyfill`](https://www.npmjs.com/package/formdata-polyfill/v/4.0.10) | 4.0.10 | MIT |
| [`gaxios`](https://www.npmjs.com/package/gaxios/v/7.1.5) | 7.1.5 | Apache-2.0 |
| [`gcp-metadata`](https://www.npmjs.com/package/gcp-metadata/v/8.1.2) | 8.1.2 | Apache-2.0 |
| [`get-stream`](https://www.npmjs.com/package/get-stream/v/9.0.1) | 9.0.1 | MIT |
| [`google-auth-library`](https://www.npmjs.com/package/google-auth-library/v/10.7.0) | 10.7.0 | Apache-2.0 |
| [`google-logging-utils`](https://www.npmjs.com/package/google-logging-utils/v/1.1.3) | 1.1.3 | Apache-2.0 |
| [`got`](https://www.npmjs.com/package/got/v/14.6.6) | 14.6.6 | MIT |
| [`hosted-git-info`](https://www.npmjs.com/package/hosted-git-info/v/9.0.3) | 9.0.3 | ISC |
| [`http-cache-semantics`](https://www.npmjs.com/package/http-cache-semantics/v/4.2.0) | 4.2.0 | BSD-2-Clause |
| [`http-proxy-agent`](https://www.npmjs.com/package/http-proxy-agent/v/9.1.0) | 9.1.0 | MIT |
| [`http2-wrapper`](https://www.npmjs.com/package/http2-wrapper/v/2.2.1) | 2.2.1 | MIT |
| [`https-proxy-agent`](https://www.npmjs.com/package/https-proxy-agent/v/7.0.6) | 7.0.6 | MIT |
| [`https-proxy-agent`](https://www.npmjs.com/package/https-proxy-agent/v/9.1.0) | 9.1.0 | MIT |
| [`human-signals`](https://www.npmjs.com/package/human-signals/v/8.0.1) | 8.0.1 | Apache-2.0 |
| [`ipaddr.js`](https://www.npmjs.com/package/ipaddr.js/v/2.5.0) | 2.5.0 | MIT |
| [`is-plain-obj`](https://www.npmjs.com/package/is-plain-obj/v/4.1.0) | 4.1.0 | MIT |
| [`is-stream`](https://www.npmjs.com/package/is-stream/v/4.0.1) | 4.0.1 | MIT |
| [`is-unicode-supported`](https://www.npmjs.com/package/is-unicode-supported/v/2.1.0) | 2.1.0 | MIT |
| [`isexe`](https://www.npmjs.com/package/isexe/v/2.0.0) | 2.0.0 | ISC |
| [`jose`](https://www.npmjs.com/package/jose/v/6.2.3) | 6.2.3 | MIT |
| [`js-tokens`](https://www.npmjs.com/package/js-tokens/v/4.0.0) | 4.0.0 | MIT |
| [`js-yaml`](https://www.npmjs.com/package/js-yaml/v/4.3.2) | 4.3.2 | MIT |
| [`jsbi`](https://www.npmjs.com/package/jsbi/v/4.3.2) | 4.3.2 | Apache-2.0 |
| [`json-bigint`](https://www.npmjs.com/package/json-bigint/v/1.0.0) | 1.0.0 | MIT |
| [`json-schema-to-ts`](https://www.npmjs.com/package/json-schema-to-ts/v/3.1.1) | 3.1.1 | MIT |
| [`json-schema-traverse`](https://www.npmjs.com/package/json-schema-traverse/v/1.0.0) | 1.0.0 | MIT |
| [`jwa`](https://www.npmjs.com/package/jwa/v/2.0.1) | 2.0.1 | MIT |
| [`jws`](https://www.npmjs.com/package/jws/v/4.0.1) | 4.0.1 | MIT |
| [`keyv`](https://www.npmjs.com/package/keyv/v/5.6.0) | 5.6.0 | MIT |
| [`koffi`](https://www.npmjs.com/package/koffi/v/3.1.1) | 3.1.1 | MIT |
| [`long`](https://www.npmjs.com/package/long/v/5.3.2) | 5.3.2 | Apache-2.0 |
| [`lowercase-keys`](https://www.npmjs.com/package/lowercase-keys/v/3.0.0) | 3.0.0 | MIT |
| [`lru-cache`](https://www.npmjs.com/package/lru-cache/v/11.5.1) | 11.5.1 | BlueOak-1.0.0 |
| [`mime-db`](https://www.npmjs.com/package/mime-db/v/1.54.0) | 1.54.0 | MIT |
| [`mime-types`](https://www.npmjs.com/package/mime-types/v/3.0.2) | 3.0.2 | MIT |
| [`mimic-response`](https://www.npmjs.com/package/mimic-response/v/4.0.0) | 4.0.0 | MIT |
| [`minisearch`](https://www.npmjs.com/package/minisearch/v/7.2.0) | 7.2.0 | MIT |
| [`ms`](https://www.npmjs.com/package/ms/v/2.0.0) | 2.0.0 | MIT |
| [`ms`](https://www.npmjs.com/package/ms/v/2.1.3) | 2.1.3 | MIT |
| [`negotiator`](https://www.npmjs.com/package/negotiator/v/0.6.4) | 0.6.4 | MIT |
| [`negotiator`](https://www.npmjs.com/package/negotiator/v/1.1.0) | 1.1.0 | MIT |
| [`node-addon-api`](https://www.npmjs.com/package/node-addon-api/v/7.1.1) | 7.1.1 | MIT |
| [`node-addon-native-custom-loader`](https://www.npmjs.com/package/node-addon-native-custom-loader/v/0.1.9) | 0.1.9 | MIT |
| [`node-addon-require-builtin`](https://www.npmjs.com/package/node-addon-require-builtin/v/0.1.9) | 0.1.9 | MIT |
| [`node-addon-require-builtin-darwin-arm64`](https://www.npmjs.com/package/node-addon-require-builtin-darwin-arm64/v/0.1.9) | 0.1.9 | MIT |
| [`node-domexception`](https://www.npmjs.com/package/node-domexception/v/1.0.0) | 1.0.0 | MIT |
| [`node-fetch`](https://www.npmjs.com/package/node-fetch/v/3.3.2) | 3.3.2 | MIT |
| [`node-pty`](https://www.npmjs.com/package/node-pty/v/1.2.0-beta.15) | 1.2.0-beta.15 | MIT |
| [`normalize-url`](https://www.npmjs.com/package/normalize-url/v/8.1.1) | 8.1.1 | MIT |
| [`npm-run-path`](https://www.npmjs.com/package/npm-run-path/v/6.0.0) | 6.0.0 | MIT |
| [`on-headers`](https://www.npmjs.com/package/on-headers/v/1.1.0) | 1.1.0 | MIT |
| [`openai`](https://www.npmjs.com/package/openai/v/7.19.0) | 7.19.0 | Apache-2.0 |
| [`p-cancelable`](https://www.npmjs.com/package/p-cancelable/v/4.0.1) | 4.0.1 | MIT |
| [`p-limit`](https://www.npmjs.com/package/p-limit/v/7.3.3) | 7.3.3 | MIT |
| [`p-retry`](https://www.npmjs.com/package/p-retry/v/4.6.2) | 4.6.2 | MIT |
| [`pako`](https://www.npmjs.com/package/pako/v/0.2.9) | 0.2.9 | MIT |
| [`parse-ms`](https://www.npmjs.com/package/parse-ms/v/4.0.0) | 4.0.0 | MIT |
| [`partial-json`](https://www.npmjs.com/package/partial-json/v/0.1.7) | 0.1.7 | MIT |
| [`path-key`](https://www.npmjs.com/package/path-key/v/3.1.1) | 3.1.1 | MIT |
| [`path-key`](https://www.npmjs.com/package/path-key/v/4.0.0) | 4.0.0 | MIT |
| [`picocolors`](https://www.npmjs.com/package/picocolors/v/1.1.1) | 1.1.1 | ISC |
| [`picomatch`](https://www.npmjs.com/package/picomatch/v/4.0.7) | 4.0.7 | MIT |
| [`pkce-challenge`](https://www.npmjs.com/package/pkce-challenge/v/5.0.1) | 5.0.1 | MIT |
| [`pretty-ms`](https://www.npmjs.com/package/pretty-ms/v/9.3.0) | 9.3.0 | MIT |
| [`protobufjs`](https://www.npmjs.com/package/protobufjs/v/7.6.5) | 7.6.5 | BSD-3-Clause |
| [`proxy-agent-negotiate`](https://www.npmjs.com/package/proxy-agent-negotiate/v/1.1.0) | 1.1.0 | MIT |
| [`quick-lru`](https://www.npmjs.com/package/quick-lru/v/5.1.1) | 5.1.1 | MIT |
| [`readdirp`](https://www.npmjs.com/package/readdirp/v/5.0.0) | 5.0.0 | MIT |
| [`require-from-string`](https://www.npmjs.com/package/require-from-string/v/2.0.2) | 2.0.2 | MIT |
| [`resolve-alpn`](https://www.npmjs.com/package/resolve-alpn/v/1.2.1) | 1.2.1 | MIT |
| [`resolve.exports`](https://www.npmjs.com/package/resolve.exports/v/2.0.3) | 2.0.3 | MIT |
| [`responselike`](https://www.npmjs.com/package/responselike/v/4.0.2) | 4.0.2 | MIT |
| [`restructure`](https://www.npmjs.com/package/restructure/v/3.0.2) | 3.0.2 | MIT |
| [`retry`](https://www.npmjs.com/package/retry/v/0.13.1) | 0.13.1 | MIT |
| [`rrule`](https://www.npmjs.com/package/rrule/v/2.8.1) | 2.8.1 | BSD-3-Clause |
| [`safe-buffer`](https://www.npmjs.com/package/safe-buffer/v/5.2.1) | 5.2.1 | MIT |
| [`saxes`](https://www.npmjs.com/package/saxes/v/6.0.0) | 6.0.0 | ISC |
| [`semver`](https://www.npmjs.com/package/semver/v/7.8.5) | 7.8.5 | ISC |
| [`sharp`](https://www.npmjs.com/package/sharp/v/0.35.5) | 0.35.5 | Apache-2.0 |
| [`shebang-command`](https://www.npmjs.com/package/shebang-command/v/2.0.0) | 2.0.0 | MIT |
| [`shebang-regex`](https://www.npmjs.com/package/shebang-regex/v/3.0.0) | 3.0.0 | MIT |
| [`signal-exit`](https://www.npmjs.com/package/signal-exit/v/4.1.0) | 4.1.0 | ISC |
| [`standardwebhooks`](https://www.npmjs.com/package/standardwebhooks/v/1.1.1) | 1.1.1 | MIT |
| [`strip-final-newline`](https://www.npmjs.com/package/strip-final-newline/v/4.0.0) | 4.0.0 | MIT |
| [`tiny-inflate`](https://www.npmjs.com/package/tiny-inflate/v/1.0.3) | 1.0.3 | MIT |
| [`ts-algebra`](https://www.npmjs.com/package/ts-algebra/v/2.0.0) | 2.0.0 | MIT |
| [`tslib`](https://www.npmjs.com/package/tslib/v/2.8.1) | 2.8.1 | 0BSD |
| [`turndown`](https://www.npmjs.com/package/turndown/v/7.2.4) | 7.2.4 | MIT |
| [`type-fest`](https://www.npmjs.com/package/type-fest/v/4.41.0) | 4.41.0 | (MIT OR CC0-1.0) |
| [`typebox`](https://www.npmjs.com/package/typebox/v/1.3.27) | 1.3.27 | MIT |
| [`undici`](https://www.npmjs.com/package/undici/v/8.11.2) | 8.11.2 | MIT |
| [`undici-types`](https://www.npmjs.com/package/undici-types/v/6.21.0) | 6.21.0 | MIT |
| [`unicode-properties`](https://www.npmjs.com/package/unicode-properties/v/1.4.1) | 1.4.1 | MIT |
| [`unicode-trie`](https://www.npmjs.com/package/unicode-trie/v/2.0.0) | 2.0.0 | MIT |
| [`unicorn-magic`](https://www.npmjs.com/package/unicorn-magic/v/0.3.0) | 0.3.0 | MIT |
| [`vary`](https://www.npmjs.com/package/vary/v/1.1.2) | 1.1.2 | MIT |
| [`web-streams-polyfill`](https://www.npmjs.com/package/web-streams-polyfill/v/3.3.3) | 3.3.3 | MIT |
| [`which`](https://www.npmjs.com/package/which/v/2.0.2) | 2.0.2 | ISC |
| [`which-command`](https://www.npmjs.com/package/which-command/v/0.1.0) | 0.1.0 | MIT |
| [`ws`](https://www.npmjs.com/package/ws/v/8.21.3) | 8.21.3 | MIT |
| [`xmlchars`](https://www.npmjs.com/package/xmlchars/v/2.2.0) | 2.2.0 | MIT |
| [`yaml`](https://www.npmjs.com/package/yaml/v/2.9.0) | 2.9.0 | ISC |
| [`yocto-queue`](https://www.npmjs.com/package/yocto-queue/v/1.2.2) | 1.2.2 | MIT |
| [`yoctocolors`](https://www.npmjs.com/package/yoctocolors/v/2.1.2) | 2.1.2 | MIT |
| [`zod`](https://www.npmjs.com/package/zod/v/4.6.6) | 4.6.6 | MIT |
<!-- /engine packages -->

## 不随安装包提供的内容 · Not included

语音识别和语音合成的模型由用户自己下载，许可见 [NOTICE](NOTICE)。Windows 本地创作用到的模型和工具也由用户选择后从发布者下载，许可和限制见[单独的声明](packages/app-win-aigc/THIRD_PARTY_NOTICES.md)。Codex、OpenCode 等其他引擎由用户自行安装，遵循各自的条款。

Speech models are downloaded by the user; see [NOTICE](NOTICE). Models and tools for local creation on Windows come from their publishers when the user chooses them; see [their notices](packages/app-win-aigc/THIRD_PARTY_NOTICES.md). Other engines, such as Codex and OpenCode, are installed by the user under their own terms.

## 许可原文 · License texts

**@base-ui/react、@base-ui/utils**

```text
MIT License

Copyright (c) 2019 Material-UI SAS

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**@dnd-kit/accessibility、@dnd-kit/core、@dnd-kit/sortable、@dnd-kit/utilities**

```text
MIT License

Copyright (c) 2021, Claudéric Demers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**@floating-ui/core、@floating-ui/dom、@floating-ui/react-dom、@floating-ui/utils**

```text
MIT License

Copyright (c) 2021-present Floating UI contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**@hugeicons/core-free-icons、@hugeicons/react**

```text
MIT License

Copyright (c) 2025 Hugeicons

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**@radix-ui/number、@radix-ui/primitive、@radix-ui/react-alert-dialog、@radix-ui/react-arrow、@radix-ui/react-checkbox、@radix-ui/react-collection、@radix-ui/react-compose-refs、@radix-ui/react-context、@radix-ui/react-context-menu、@radix-ui/react-dialog、@radix-ui/react-direction、@radix-ui/react-dismissable-layer、@radix-ui/react-dropdown-menu、@radix-ui/react-focus-guards、@radix-ui/react-focus-scope、@radix-ui/react-hover-card、@radix-ui/react-id、@radix-ui/react-menu、@radix-ui/react-popover、@radix-ui/react-popper、@radix-ui/react-portal、@radix-ui/react-presence、@radix-ui/react-primitive、@radix-ui/react-radio-group、@radix-ui/react-roving-focus、@radix-ui/react-scroll-area、@radix-ui/react-select、@radix-ui/react-slot、@radix-ui/react-tabs、@radix-ui/react-toast、@radix-ui/react-toggle、@radix-ui/react-toggle-group、@radix-ui/react-tooltip、@radix-ui/react-use-callback-ref、@radix-ui/react-use-controllable-state、@radix-ui/react-use-effect-event、@radix-ui/react-use-is-hydrated、@radix-ui/react-use-layout-effect、@radix-ui/react-use-previous、@radix-ui/react-use-size、@radix-ui/react-visually-hidden、radix-ui**

```text
MIT License

Copyright (c) 2022 WorkOS

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**@tiptap/core、@tiptap/extension-blockquote、@tiptap/extension-bold、@tiptap/extension-code、@tiptap/extension-code-block、@tiptap/extension-document、@tiptap/extension-hard-break、@tiptap/extension-heading、@tiptap/extension-horizontal-rule、@tiptap/extension-italic、@tiptap/extension-link、@tiptap/extension-list、@tiptap/extension-paragraph、@tiptap/extension-strike、@tiptap/extension-text、@tiptap/extension-underline、@tiptap/extensions、@tiptap/markdown、@tiptap/react、@tiptap/starter-kit**

```text
MIT License

Copyright (c) 2025, Tiptap GmbH

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**@ungap/structured-clone**

```text
ISC License

Copyright (c) 2021, Andrea Giammarchi, @WebReflection

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE
OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
```

**@xterm/addon-fit**

```text
Copyright (c) 2019, The xterm.js authors (https://github.com/xtermjs/xterm.js)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

**@xterm/xterm**

```text
Copyright (c) 2017-2019, The xterm.js authors (https://github.com/xtermjs/xterm.js)
Copyright (c) 2014-2016, SourceLair Private Company (https://www.sourcelair.com)
Copyright (c) 2012-2013, Christopher Jeffrey (https://github.com/chjj/)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

**@xyflow/react、@xyflow/system**

```text
MIT License

Copyright (c) 2019-2024 webkid GmbH

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**aria-hidden、react-remove-scroll、react-style-singleton、use-callback-ref、use-sidecar**

```text
MIT License

Copyright (c) 2017 Anton Korzunov

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**bail、ccount、mdast-util-to-string、unist-util-position、unist-util-visit**

```text
(The MIT License)

Copyright (c) 2015 Titus Wormer <tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**classcat**

```text
Copyright © Jorge Bucaran <<https://jorgebucaran.com>>

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the 'Software'), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**comma-separated-tokens、hast-util-whitespace、mdast-util-to-hast、space-separated-tokens、unist-util-stringify-position、unist-util-visit-parents**

```text
(The MIT License)

Copyright (c) 2016 Titus Wormer <tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**d3-color、d3-dispatch、d3-drag、d3-interpolate、d3-selection、d3-timer、d3-transition、d3-zoom**

```text
Copyright 2010-2026 Mike Bostock

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```

**d3-ease**

```text
Copyright 2010-2026 Mike Bostock
Copyright 2001 Robert Penner
All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

* Neither the name of the author nor the names of contributors may be used to
  endorse or promote products derived from this software without specific prior
  written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

**decode-named-character-reference、hast-util-to-jsx-runtime、markdown-table、mdast-util-find-and-replace、mdast-util-from-markdown、mdast-util-gfm、mdast-util-gfm-footnote、mdast-util-to-markdown、micromark、micromark-core-commonmark、micromark-extension-gfm-table、micromark-factory-destination、micromark-factory-label、micromark-factory-space、micromark-factory-title、micromark-factory-whitespace、micromark-util-character、micromark-util-chunked、micromark-util-classify-character、micromark-util-combine-extensions、micromark-util-decode-numeric-character-reference、micromark-util-decode-string、micromark-util-html-tag-name、micromark-util-normalize-identifier、micromark-util-resolve-all、micromark-util-sanitize-uri、micromark-util-subtokenize、remark-gfm、remark-rehype、vfile-message**

```text
(The MIT License)

Copyright (c) Titus Wormer <tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**escape-string-regexp、is-plain-obj**

```text
MIT License

Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**estree-util-is-identifier-name、mdast-util-gfm-autolink-literal、mdast-util-gfm-strikethrough、mdast-util-gfm-table、mdast-util-gfm-task-list-item、micromark-extension-gfm、micromark-extension-gfm-autolink-literal、micromark-extension-gfm-strikethrough、micromark-extension-gfm-task-list-item**

```text
(The MIT License)

Copyright (c) 2020 Titus Wormer <tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**extend**

```text
The MIT License (MIT)

Copyright (c) 2014 Stefan Thomas

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**fast-equals**

```text
MIT License

Copyright (c) 2025 Tony Quetano

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**framer-motion**

```text
The MIT License (MIT)

Copyright (c) 2018 Framer B.V.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**get-nonce**

```text
MIT License

Copyright (c) 2020 Anton Korzunov

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**html-url-attributes**

```text
(The MIT License)

Copyright (c) Titus Wormer

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

**inline-style-parser**

```text
(The MIT License)

Copyright (c) 2012 TJ Holowaychuk <tj@vision-media.ca>

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the 'Software'), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**linkifyjs**

```text
Copyright (c) 2024 Nick Frasser

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

**longest-streak、trim-lines**

```text
(The MIT License)

Copyright (c) 2015 Titus Wormer <mailto:tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**marked**

```text
# License information

## Contribution License Agreement

If you contribute code to this project, you are implicitly allowing your code
to be distributed under the MIT license. You are also implicitly verifying that
all code is your original work. `</legalese>`

## Marked

Copyright (c) 2018+, MarkedJS (https://github.com/markedjs/)
Copyright (c) 2011-2018, Christopher Jeffrey (https://github.com/chjj/)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## Markdown

Copyright © 2004, John Gruber
http://daringfireball.net/
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
* Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
* Neither the name “Markdown” nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

This software is provided by the copyright holders and contributors “as is” and any express or implied warranties, including, but not limited to, the implied warranties of merchantability and fitness for a particular purpose are disclaimed. In no event shall the copyright owner or contributors be liable for any direct, indirect, incidental, special, exemplary, or consequential damages (including, but not limited to, procurement of substitute goods or services; loss of use, data, or profits; or business interruption) however caused and on any theory of liability, whether in contract, strict liability, or tort (including negligence or otherwise) arising in any way out of the use of this software, even if advised of the possibility of such damage.
```

**mdast-util-phrasing**

```text
(The MIT License)

Copyright (c) 2017 Titus Wormer <tituswormer@gmail.com>
Copyright (c) 2017 Victor Felder <victor@draft.li>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**micromark-extension-gfm-footnote**

```text
(The MIT License)

Copyright (c) 2021 Titus Wormer <tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**motion、motion-dom、motion-utils**

```text
The MIT License (MIT)

Copyright (c) 2024 [Motion](https://motion.dev) B.V.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**orderedmap、w3c-keyname**

```text
Copyright (C) 2016 by Marijn Haverbeke <marijn@haverbeke.berlin> and others

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

**property-information**

```text
(The MIT License)

Copyright (c) Titus Wormer <mailto:tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**prosemirror-commands、prosemirror-dropcursor、prosemirror-gapcursor、prosemirror-history、prosemirror-keymap、prosemirror-model、prosemirror-schema-list、prosemirror-state、prosemirror-transform、prosemirror-view**

```text
Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

**react、react-dom、scheduler**

```text
MIT License

Copyright (c) Facebook, Inc. and its affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**react-markdown**

```text
The MIT License (MIT)

Copyright (c) Espen Hovlandsdal

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**remark-parse**

```text
(The MIT License)

Copyright (c) 2014 Titus Wormer <tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

**rope-sequence**

```text
Copyright (C) 2016 by Marijn Haverbeke <marijn@haverbeke.berlin>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

**style-to-js**

```text
The MIT License (MIT)

Copyright (c) 2020 Menglin "Mark" Xu <mark@remarkablemark.org>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**style-to-object**

```text
The MIT License (MIT)

Copyright (c) 2017 Menglin "Mark" Xu <mark@remarkablemark.org>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**trough**

```text
(The MIT License)

Copyright (c) 2016 Titus Wormer <tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

**tslib**

```text
Copyright (c) Microsoft Corporation.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
```

**unified、vfile**

```text
(The MIT License)

Copyright (c) 2015 Titus Wormer <tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

**unist-util-is**

```text
(The MIT license)

Copyright (c) 2015 Titus Wormer <tituswormer@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**use-sync-external-store**

```text
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**zustand**

```text
MIT License

Copyright (c) 2019 Paul Henschel

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**react-remove-scroll-bar**

包里没有许可文件，它的 `package.json` 写明许可是 MIT，作者 Anton Korzunov。The package has no license file; its `package.json` states MIT, by Anton Korzunov.
