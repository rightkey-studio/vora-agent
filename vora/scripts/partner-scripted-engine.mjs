import { randomUUID } from 'node:crypto'

// An engine whose turns the check drives by hand. A turn runs from send()
// until finish(); interrupt() ends it as stopped. With `steer`, input steered
// into a running turn is kept in `steered`; read() has the model read what it
// has not yet, and `refusal`, when set, is what the engine refuses it with.
export function scriptedEngine({ steer = false } = {}) {
  const handles = []
  const engine = {
    id: 'hx-scripted',
    capabilities: { steer, imageInput: true, nativeCompaction: false, nativeSubagents: false, mcp: false, plan: true },
    handles,
    stage: async images => images.map(image => ({ staged: image.mediaType, bytes: image.data.length })),
    stageFiles: async files => files.map(file => ({ stagedFile: file.name ?? '', bytes: file.data.length })),
    async start(spec) {
      const handle = {
        id: randomUUID(), running: false, sent: [], steered: [], unread: [], refusal: null, primed: [], answers: [], interrupts: 0,
        stageImages: images => engine.stage(images),
        stageFiles: files => engine.stageFiles(files),
        prime(context) { handle.primed.push(context) },
        send(input) {
          handle.sent.push(input)
          handle.running = true
          spec.onEvent({ type: 'status', running: true })
        },
        async steer(input) {
          if (handle.refusal) throw handle.refusal
          handle.steered.push(input)
          handle.unread.push(input.clientId)
        },
        read() { for (const clientId of handle.unread.splice(0)) spec.onEvent({ type: 'steered', clientId }) },
        emit: event => spec.onEvent(event),
        finish(outcome = 'completed') {
          handle.running = false
          handle.unread = []
          spec.onEvent({ type: 'turn-end', outcome })
          spec.onEvent({ type: 'status', running: false })
        },
        interrupt() {
          handle.interrupts += 1
          handle.finish('interrupted')
        },
        respond(id, answer) {
          handle.answers.push([id, answer])
          spec.onEvent({ type: 'interaction-settled', id, kind: answer.decision ? 'approval' : 'question', outcome: answer.decision ? (answer.decision === 'allow' ? 'allowed' : 'rejected') : 'answered', ...(answer.answers ? { answer } : {}) })
        },
        whenIdle: async () => {},
        refresh() { handle.refreshes = (handle.refreshes ?? 0) + 1 },
        nativeTools: async () => [],
        close: async () => {},
        spec,
      }
      handles.push(handle)
      return handle
    },
    async resume() { throw Object.assign(Error('no native session'), { code: 'native-missing' }) },
    catalog: async () => ({
      sources: [{ id: 'hx-source', name: '桩来源', models: [{ id: 'hx-model-a', name: '桩模型甲' }, { id: 'hx-model-b', name: '桩模型乙' }] }],
      fallback: { provider: 'hx-source', model: 'hx-model-a' }, failures: [],
    }),
    describeModel: async route => (route.model === 'hx-model-b' ? { efforts: [{ id: 'low', name: '低' }, { id: 'high', name: '高' }], defaultEffort: 'low' } : { efforts: [] }),
    workModes: async () => [{ id: 'standard', name: '标准' }, { id: 'hx-mode', name: '桩方式', description: '测试用的工作方式' }],
    permissionModes: async () => ['ask', 'full'],
    sharedSkills: async () => [{ name: 'hx-shared-skill', description: '共享的测试技能', userInvocable: true }],
    auxiliaryDefault: { provider: 'hx-source', model: 'hx-model-a' },
    // One-shot replies: every request is kept, and `reply` (replaceable) answers it.
    completions: [],
    reply: async () => '把这个改动的测试也补上',
    async completeText(request) {
      engine.completions.push(request)
      return engine.reply(request)
    },
  }
  return engine
}
