import { useEffect } from 'react'

// The official first-run steps (dsh-client-ui-settings-models, Web 0.1.5-rc.2) are DeepSeek's: a versioned beta notice
// and a blocking "add an API key" modal that makes the app root inert. Vora Agent follows Cindy instead (KB-263): no
// notice and no modal; while no model is usable the new-conversation home offers the ways to get one under the
// composer (hero-start.js). Both official steps are replaced by registering the same step ids below the official
// priority, and each replacement completes at once.
const STEPS = [{ id: 'welcome-notice', order: -100 }, { id: 'deepseek-official', order: 0 }]
const STEP_PRIORITY = -1
const SETTINGS_SERVICES = ['configForms', 'settingsScope']
// Desktop DSH 0.2 also runs DeepSeek's own introduction (dsh-client-ui-settings-account) as the `shell.overlay` entry
// `desktop-onboarding` once a DeepSeek account signs in: a full-window stage with DeepSeek's welcome, purpose and credit
// steps. In Vora Agent a DeepSeek account is only one way to a model, so the entry is shadowed by id (KB-292). Left in
// place, it also covers whatever is already open: its window-drag band follows an open Settings in document order, so
// every click there moves the window instead.
const DESKTOP_ONBOARDING = { name: 'shell.overlay', id: 'desktop-onboarding', priority: -1 }

function SkipStep({ complete }) {
  useEffect(() => { complete() }, [complete])
  return null
}

const NoIntroduction = () => null

// The steps register at once, without waiting for any service: a step registered later than the official one would
// let the DeepSeek modal mount in between.
export function registerOnboarding(ctx, readiness) {
  ctx.slots.inject('settings.onboarding', function* () {
    for (const step of STEPS) yield ctx.slots.register({ name: 'settings.onboarding', ...step, priority: STEP_PRIORITY }, SkipStep)
  })
  ctx.slots.inject('shell.overlay', () => ctx.slots.register(DESKTOP_ONBOARDING, NoIntroduction))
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
