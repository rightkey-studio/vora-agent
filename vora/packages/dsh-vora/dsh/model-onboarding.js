import { createElement as h, useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight01Icon, Cancel01Icon, Key01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { createModelReadiness } from './model-readiness.js'

// The official first-run steps (dsh-client-ui-settings-models, Web 0.1.5-rc.2) are DeepSeek's: a versioned beta notice
// and a blocking "add an API key" modal that makes the app root inert. Vora Agent follows Cindy instead (KB-263): no
// notice, and while no model is usable a dismissible card under the new-conversation composer. Both are replaced by
// registering the same step ids below the official priority; the settings shell mounts a step only while the current
// conversation is blank, which is exactly when that card belongs on screen.
const STEPS = { notice: { id: 'welcome-notice', order: -100 }, model: { id: 'deepseek-official', order: 0 } }
const STEP_PRIORITY = -1
const MODELS_SECTION = 'models'
const SETTINGS_SERVICES = ['configForms', 'settingsScope']
// Cindy keeps a dismissal until any provider connects, then forgets it so the card returns if every model goes away.
const DISMISS_KEY = 'dsh-vora.model-card.dismissed'

const dismissal = {
  read() { try { return localStorage.getItem(DISMISS_KEY) === '1' } catch { return false } },
  write(value) { try { value ? localStorage.setItem(DISMISS_KEY, '1') : localStorage.removeItem(DISMISS_KEY) } catch {} },
}

function SkipNotice({ complete }) {
  useEffect(() => { complete() }, [complete])
  return null
}

// The hero composer stack: the chain's fallback is the default composer bar, rendered under data-composer-seat.
const findHeroStack = () => document.querySelector('[data-composer-seat] [data-chain-overlay-fallback] > div')

function useHeroStack() {
  const [stack, setStack] = useState(findHeroStack)
  useEffect(() => {
    const observer = new MutationObserver(() => setStack(current => (current?.isConnected ? current : findHeroStack())))
    observer.observe(document.body, { childList: true, subtree: true })
    setStack(findHeroStack())
    return () => observer.disconnect()
  }, [])
  return stack
}

const icon = (glyph, size) => h(HugeiconsIcon, { icon: glyph, size, strokeWidth: 1.5, absoluteStrokeWidth: true, 'aria-hidden': true })

function ModelCard({ openSection, onDismiss }) {
  return h('section', { className: 'vora-model-card', 'aria-labelledby': 'vora-model-card-title' },
    h('div', { className: 'vora-model-card-head' },
      h('div', { className: 'vora-model-card-copy' },
        h('h2', { id: 'vora-model-card-title', className: 'vora-model-card-title' }, '连接一个模型'),
        h('p', { className: 'vora-model-card-desc' }, 'Vora 积分即将开放，现在可以先用自己的 API Key。')),
      h(Tooltip, { label: '关闭', side: 'top', delayMs: 150 },
        h('button', { type: 'button', className: 'vora-model-card-close', 'aria-label': '关闭', onClick: onDismiss }, icon(Cancel01Icon, 20)))),
    h('button', { type: 'button', className: 'vora-model-card-row', 'data-vora-glow': '', onClick: () => openSection(MODELS_SECTION) },
      h('span', { className: 'vora-model-card-icon' }, icon(Key01Icon, 16)),
      h('span', { className: 'vora-model-card-text' },
        h('span', { className: 'vora-model-card-label' }, '填写 API Key'),
        h('span', { className: 'vora-model-card-sub' }, '在设置里添加 DeepSeek、OpenAI 等服务商')),
      h('span', { className: 'vora-model-card-chevron' }, icon(ArrowRight01Icon, 14))))
}

function ModelStep({ complete, openSection, readiness }) {
  const { status } = useSyncExternalStore(readiness.subscribe, readiness.getSnapshot)
  const [dismissed, setDismissed] = useState(dismissal.read)
  const stack = useHeroStack()
  useEffect(() => { readiness.load() }, [readiness])
  useEffect(() => {
    if (status === 'ready') dismissal.write(false)
    if (status === 'ready' || status === 'unknown' || dismissed) complete()
  }, [status, dismissed, complete])
  if (status !== 'missing' || dismissed || stack === null) return null
  const dismiss = () => { dismissal.write(true); setDismissed(true) }
  return createPortal(h(ModelCard, { openSection, onDismiss: dismiss }), stack)
}

// Both steps register at once, without waiting for any service: a step registered later than the official one would let
// the DeepSeek modal mount in between. The model step stays at 'loading' until the remotes it reads are injected.
export function registerOnboarding(ctx) {
  const readiness = createModelReadiness()
  const Step = (props) => h(ModelStep, { ...props, readiness })
  ctx.slots.inject('settings.onboarding', function* () {
    yield ctx.slots.register({ name: 'settings.onboarding', ...STEPS.notice, priority: STEP_PRIORITY }, SkipNotice)
    yield ctx.slots.register({ name: 'settings.onboarding', ...STEPS.model, priority: STEP_PRIORITY }, Step)
  })
  // The settings mirror is the same face under two names: `settingsScope` on Web DSH 0.1.5, `configForms` on the DSH 0.2
  // runtime inside the Desktop app. Each host provides one of them, so exactly one of these injections ever runs.
  for (const settings of SETTINGS_SERVICES) {
    ctx.inject(['remote', 'remote.llm', 'remote.credentials', 'remote.session', settings], (sub) => {
      sub.effect(() => readiness.connect({ llm: sub.remote.llm, credentials: sub.remote.credentials, session: sub.remote.session,
        describe: sub[settings].describe() }), 'dsh-vora: model readiness source')
      sub.effect(() => {
        const offs = [
          sub.remote.$on('llm/adapters-updated', readiness.load),
          sub.remote.$on('credentials/record-updated', readiness.load),
          sub.remote.$on('credentials/reference-updated', readiness.load),
          sub.remote.$on('settings/document-updated', readiness.load),
          sub.on('connection/reset', readiness.load),
        ]
        return () => { for (const off of offs) off() }
      }, 'dsh-vora: model readiness refresh')
    })
  }
}
