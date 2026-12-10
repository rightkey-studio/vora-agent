import { createElement as h } from 'react'
import AVATAR from '../assets/brand/vora-agent-avatar.webp'
import DEEPSEEK_MARK_SVG from '../assets/brand/deepseek-mark.svg'
import WORDMARK_SVG from '../assets/brand/vora-agent-wordmark.svg'

// DESIGN.md §11: the host's replaceable brand slots carry the Vora mark. The official brand package fills them at
// priority 0 in the `official` build, and without it the shell falls back to its own fish; a single slot renders its
// lowest priority (KB-261), so registering below 0 shows Vora in every build without removing the official package.
export const BRAND_PRIORITY = -1

// The VORA symbol from vora-frontend (src/assets/brand/vora-symbol.svg): the V and the bar floating in its notch.
const SYMBOL_PATH = 'M16 28 L76 28 L128 118.07 L180 28 L240 28 L128 221.99 Z M98.24 44 L157.76 44 L135.82 82 L120.18 82 Z'

// Solid ink until the metal material lands; DESIGN.md §11 names solid colour as the mark's fallback.
export function VoraMark({ size = 24, className }) {
  return h('svg', { className, width: size, height: size, viewBox: '0 0 256 256', 'aria-hidden': 'true', focusable: 'false', 'data-vora-mark': '' },
    h('path', { d: SYMBOL_PATH, fill: 'currentColor', fillRule: 'evenodd' }))
}

export const ENDORSEMENT = 'Built on DeepSeek Harness'

// The new conversation's hero (DESIGN.md §11): the partner's round avatar beside the full Vora Agent wordmark, one row
// starting at the composer card's left edge. The wordmark is the shipped SVG (VORA in ink, the cobalt AGENT tag with
// its own white letters); the avatar is the Vora Agent mascot, the same image as the app icon and the default
// partner. The endorsement
// line (DeepSeek's whale and "Built on DeepSeek Harness") stands on the tag's top edge as in the logo's endorsed
// lockup, but as live text: drawn inside the SVG it would be about 4px tall at this size.
export function VoraHero() {
  return h('span', { 'data-vora-hero': '', role: 'img', 'aria-label': `Vora Agent, ${ENDORSEMENT}` },
    h('img', { 'data-vora-hero-avatar': '', src: AVATAR, alt: '', draggable: false }),
    h('span', { 'data-vora-hero-wordmark': '' },
      h('span', { dangerouslySetInnerHTML: { __html: WORDMARK_SVG } }),
      h('span', { 'data-vora-hero-endorsement': '' },
        h('span', { dangerouslySetInnerHTML: { __html: DEEPSEEK_MARK_SVG } }),
        ENDORSEMENT)))
}

const Empty = () => null

const heroHeadline = ':has(> * > [data-slot="conversation.hero.brand.mark"])'
export const BRAND_CSS = [
  '[data-vora-mark]{display:block;color:var(--vora-ink)}',
  // The rail has no brand row (DESIGN.md §7.1): the wide row is collapsed, height included, so the first nav row
  // follows the strip that holds the window buttons and the collapse toggle. Only the collapsed rail's toggle, where
  // the official rail shows a mark until hovered, keeps the V. Anchored on the slot (row > brand > identity > mark > slot).
  ':root body :has(> * > * > * > [data-slot="sidebar.brand.mark"]:not([data-sidebar-toggle] *)){display:none}',
  // Without the brand row, the official spacing under the strip (the strip's 52px keeps 12px below the toggle for
  // the brand, the scroll region adds 4px, its grid 8px + 2px around the hidden panel list) leaves a gap above the
  // first nav row. The wide strip ends 1px under the toggle, which stays where the official strip centres it (11px
  // down, level with the window buttons); the scroll grid keeps 4px for the raised 新对话's shadow.
  ':root body :has(> [data-sidebar-toggle]):has(~ * > [data-sidebar-scrollport]){height:40px;padding-top:11px;align-items:flex-start}',
  ':root body :has(> [data-sidebar-scrollport]){margin-top:0}',
  ':root body [data-sidebar-scrollport]{grid-template-rows:4px 0 0 max-content}',
  // The official headline centres the fish above a title group; the hero replaces both. The composer card is 16px
  // wider than the stack the headline spans (8px each side), so the row steps 8px out on both sides to span the card.
  // What another plugin adds to the row marks itself [data-vora-hero-side] and stays (dsh-assistant's Vora/Codex choice).
  `:root body ${heroHeadline}{justify-content:flex-start;margin-inline:-8px}`,
  `:root body ${heroHeadline} > :not(:has(> [data-slot="conversation.hero.brand.mark"]),[data-vora-hero-side]){display:none}`,
  '[data-vora-hero]{display:flex;align-items:center;gap:12px}',
  '[data-vora-hero-avatar]{flex:none;display:block;width:42px;height:42px;border-radius:50%;corner-shape:round;object-fit:cover;box-shadow:0 0 0 1px var(--vora-edge-float);user-select:none}',
  '[data-vora-hero-wordmark]{position:relative;display:block;color:var(--vora-ink)}',
  // The endorsement sits on the AGENT tag: its left edge at the tag's (x 859.76 of the 16–1264 viewBox, 67.6%), its
  // bottom 2px above the tag's top (y 116.31 of 30–225, 44.3% down). It may run past the tag's right end.
  '[data-vora-hero-endorsement]{position:absolute;left:67.6%;bottom:calc(55.7% + 2px);display:flex;align-items:center;gap:3px;color:var(--vora-muted);font-size:10px;font-weight:500;line-height:12px;letter-spacing:.01em;white-space:nowrap}',
  '[data-vora-deepseek-mark]{display:block;width:12px;height:12px}',
  '[data-vora-wordmark]{display:block;width:auto;height:36px}',
].join('\n')

export function registerBrand(slots) {
  slots.inject('sidebar.brand.mark', () => slots.inject('sidebar.brand.name', function* () {
    yield slots.register({ name: 'sidebar.brand.mark', priority: BRAND_PRIORITY }, VoraMark)
    yield slots.register({ name: 'sidebar.brand.name', priority: BRAND_PRIORITY }, Empty)
  }))
  slots.inject('conversation.hero.brand.mark', () => slots.register({ name: 'conversation.hero.brand.mark', priority: BRAND_PRIORITY }, VoraHero))
}
