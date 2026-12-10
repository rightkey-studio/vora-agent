import { createElement as h, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import {
  Clock01Icon, ComputerTerminal01Icon, File02Icon, Folder02Icon, Image02Icon, Key01Icon, News01Icon, PaintBrush02Icon,
  ShuffleIcon, SourceCodeIcon, Cancel01Icon, UserCircleIcon, Video01Icon, ViewIcon, Wallet01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { MENU_ROW, attachMenuHighlight } from './menu-highlight.js'

// What sits under the new-conversation composer (Cindy's home suggestions, KB-286): a short list of example tasks that
// shows what a prompt can do, with 换一批 and 不再显示; and, while no model is usable, one row of the three ways to get
// one. The block hangs below the composer card out of flow, so the card keeps the hero's centre whatever it holds.
// Clicking a task only fills the composer; nothing is sent.

const HIDE_KEY = 'dsh-vora.home-suggestions.hidden'
const BATCH = 4

const TASKS = [
  { id: 'watch-page', glyph: ViewIcon, label: '替我盯住一个网页', prompt: '帮我盯住一个网页，有我关心的变化时提醒我。和我确定网址、关注点和检查频率。' },
  { id: 'album-page', glyph: Image02Icon, label: '把这批照片做成相册页', prompt: '用我的照片做一个漂亮、方便翻看的相册网页，做好后打开给我看，保留原图。' },
  { id: 'one-pager', glyph: File02Icon, label: '把这些材料汇总成一页', prompt: '把我提供的材料整理成一页，让我快速抓住重点。' },
  { id: 'covers', glyph: PaintBrush02Icon, label: '做一组小红书封面', prompt: '帮我做一组小红书封面。先问我主题、风格和张数，出图前给我看文案和构图方案。' },
  { id: 'parse-link', glyph: Video01Icon, label: '解析一条视频链接', prompt: '帮我解析一条短视频链接，拿到无水印的视频、封面和文案。先问我链接。' },
  { id: 'morning-brief', glyph: News01Icon, label: '定制我的每日晨报', prompt: '帮我设置每日晨报，和我确定关注的内容和接收时间。' },
  { id: 'organize-folder', glyph: Folder02Icon, label: '把一个文件夹归类整理', prompt: '帮我整理一个文件夹，让文件更容易找。先和我确定文件夹及整理方案，不删除文件。' },
  { id: 'routine', glyph: Clock01Icon, label: '每天替我做一件事', prompt: '我想让你每天定时替我做一件事。先问我是什么事、几点做、结果怎么给我。' },
  { id: 'expense', glyph: Wallet01Icon, label: '做个记账小工具', prompt: '帮我做个适合自己的记账小工具，功能和用法可以一起聊聊，做好后给我试用。' },
  { id: 'explore-repo', glyph: SourceCodeIcon, label: '带我了解这个项目', prompt: '带我了解当前工作区里的项目，讲清它是做什么的、怎么运行，以及值得深入看的地方。' },
]

const hiddenPreference = {
  read() { try { return localStorage.getItem(HIDE_KEY) === '1' } catch { return false } },
  write() { try { localStorage.setItem(HIDE_KEY, '1') } catch {} },
}

// The next batch never repeats a task of the one on screen while the catalogue has enough others.
function drawBatch(previous) {
  const shown = new Set(previous?.map(task => task.id))
  const fresh = TASKS.filter(task => !shown.has(task.id))
  const pool = fresh.length >= BATCH ? fresh : TASKS
  const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, BATCH)
  return TASKS.filter(task => picked.includes(task))
}

const icon = (glyph, size = 16) => h(HugeiconsIcon, { icon: glyph, size, strokeWidth: 1.5, absoluteStrokeWidth: true, 'aria-hidden': true })

// The hero composer's input bar: the last box of the composer stack, rendered under data-composer-seat. The slot
// renderer wraps it in a `display: contents` box, which cannot anchor anything, so the bar is the box inside that.
function findInputBar() {
  let box = document.querySelector('[data-composer-seat] [data-chain-overlay-fallback] > div > :last-child')
  while (box && getComputedStyle(box).display === 'contents') box = box.firstElementChild
  return box
}

function useInputBar() {
  const [bar, setBar] = useState(findInputBar)
  useEffect(() => {
    const observer = new MutationObserver(() => setBar(current => (current?.isConnected ? current : findInputBar())))
    observer.observe(document.body, { childList: true, subtree: true })
    setBar(findInputBar())
    return () => observer.disconnect()
  }, [])
  return bar
}

function useGlide() {
  const detach = useRef(null)
  return useCallback((node) => {
    detach.current?.()
    detach.current = node ? attachMenuHighlight(node, node.querySelector(':scope > .vora-hero-glide')) : null
  }, [])
}

function ModelWays({ ways }) {
  return h('div', { className: 'vora-hero-ways', role: 'group', 'aria-label': '先接一个模型' },
    h('span', { className: 'vora-hero-ways-lead' }, '先接一个模型'),
    ways.map(way => h('button', { key: way.id, type: 'button', className: 'vora-hero-way', 'data-vora-glow': '', 'aria-busy': way.busy || undefined, disabled: way.busy, onClick: way.run },
      icon(way.glyph, 16), h('span', null, way.label), way.note ? h('span', { className: 'vora-hero-way-note' }, way.note) : null)))
}

function Suggestions({ onPick, onHide }) {
  const [batch, setBatch] = useState(() => drawBatch(null))
  const glide = useGlide()
  return h('div', { className: 'vora-hero-suggestions' },
    h('div', { ref: glide, className: 'vora-hero-tasks', role: 'list', 'aria-label': '可以这样开始' },
      h('span', { className: 'vora-hero-glide', 'aria-hidden': true }),
      batch.map(task => h('button', { key: task.id, type: 'button', role: 'listitem', className: 'vora-hero-task', [MENU_ROW]: '', 'aria-description': task.prompt, onClick: () => onPick(task.prompt) },
        icon(task.glyph), h('span', { className: 'vora-hero-task-label' }, task.label)))),
    h('div', { className: 'vora-hero-foot' },
      h('button', { type: 'button', className: 'vora-hero-foot-action', onClick: () => setBatch(drawBatch) }, icon(ShuffleIcon, 12), '换一批'),
      h('button', { type: 'button', className: 'vora-hero-foot-action', onClick: onHide }, icon(Cancel01Icon, 12), '不再显示')))
}

// `fill` writes a prompt into the composer of the blank session behind the hero; `useWays()` gives the ways to a model.
function HeroStart({ readiness, useWays, fill }) {
  const { status } = useSyncExternalStore(readiness.subscribe, readiness.getSnapshot)
  const [hidden, setHidden] = useState(hiddenPreference.read)
  const bar = useInputBar()
  const ways = useWays()
  useEffect(() => { readiness.load() }, [readiness])
  const needsModel = status === 'missing'
  if (bar === null || (hidden && !needsModel)) return null
  const hide = () => { hiddenPreference.write(); setHidden(true) }
  return createPortal(h('div', { className: 'vora-hero-start' },
    needsModel ? h(ModelWays, { ways }) : null,
    hidden ? null : h(Suggestions, { onPick: fill, onHide: hide })), bar)
}

export const MODEL_WAY_GLYPHS = { apiKey: Key01Icon, deepseek: UserCircleIcon, codex: ComputerTerminal01Icon }

// Mounted through `conversation.hero.options`, whose entries live exactly as long as the hero does. The entry renders
// nothing in that row; the block goes to the input bar through a portal.
export function registerHeroStart(ctx, { readiness, useWays }) {
  ctx.slots.inject('conversation.hero.options', () => ctx.slots.register({
    name: 'conversation.hero.options', id: 'vora-hero-start', label: '首页推荐与模型接入',
    inject: (sessionId) => ({ sessionId }),
  }, ({ sessionId }) => {
    const fill = (prompt) => {
      const scope = ctx.sessions.scope(sessionId)
      const input = scope?.get('conversation')?.input.for(scope)
      if (input === undefined) return
      input.setDraft(prompt)
      input.focus()
    }
    return h(HeroStart, { readiness, useWays, fill })
  }))
}
