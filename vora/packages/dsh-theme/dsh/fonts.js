import googleSansFlex from './fonts/GoogleSansFlex.woff2'
import plexMonoRegular from './fonts/IBMPlexMono-Regular.ttf'
import plexMonoBold from './fonts/IBMPlexMono-Bold.ttf'

// DESIGN.md §3: Latin and figures in Google Sans Flex, Chinese in PingFang (Microsoft YaHei on Windows), figures that
// line up (ids, timers, code) in IBM Plex Mono. The files ship with the theme (SIL OFL 1.1, licences beside them), so
// nothing is fetched. Google Sans Flex is cut to Latin and punctuation and pinned upright (its slant axis removed); Plex
// keeps its Reserved Font Name, so its files ship unmodified.
//
// The official theme keeps the built-in stacks in `--dsh-font-family-*-default` and puts the user's own choice
// (Settings → Appearance) in front of them, so redefining the defaults changes every official and plugin surface while a
// font the user picked still wins. Body copy is set a little narrow and square; headings open up and round off.
const TEXT = '"Google Sans Flex", "PingFang SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
const CODE = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace'

export const FONT_CSS = [
  `@font-face{font-family:"Google Sans Flex";src:url(${googleSansFlex}) format("woff2");font-style:normal;font-weight:1 1000;font-stretch:25% 151%;font-display:swap}`,
  `@font-face{font-family:"IBM Plex Mono";src:url(${plexMonoRegular}) format("truetype");font-style:normal;font-weight:400;font-display:swap}`,
  `@font-face{font-family:"IBM Plex Mono";src:url(${plexMonoBold}) format("truetype");font-style:normal;font-weight:700;font-display:swap}`,
  `:root:root{--dsh-font-family-text-default:${TEXT};--dsh-font-family-code-default:${CODE}}`,
  ':root body{font-stretch:92%;font-variation-settings:"ROND" 0}',
  ':root body :is(h1,h2,h3){font-stretch:100%;font-variation-settings:"ROND" 40}',
].join('\n')
