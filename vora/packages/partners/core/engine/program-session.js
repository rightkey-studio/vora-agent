// One partner session on an official program the user installed (Antigravity,
// OpenCode, Pi): the life of a turn, the user's answers, input handed in while a
// turn runs, compaction, and letting an unused session go. How the program is
// spoken to is its engine's own part, in the methods a subclass gives.

import { randomUUID } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { dirname, isAbsolute, relative, sep } from 'node:path'
import { EngineError } from './interface.js'
import { PERMISSION_FULL } from './permissions.js'
import { clockText, fitTurnImages, inputsOf, parseLeadingSlash, referencedFilesText, writeTurnFiles } from './turn-input.js'

const NO_TURN = '这项工具只能在伙伴正在进行的这一轮里用'
const TURN_OVER = '这一轮已经结束'

/** What `ask` resolves with when nobody answered. */
export const CANCELLED = Symbol('cancelled')

export const textBlock = value => ({ type: 'text', text: value })

/** The partner's skills as instructions, for a program that cannot take them one by one. */
export function skillsText({ enabled, disabled }) {
  const parts = []
  if (enabled.length) parts.push(['# 你的技能', '需要用到一项技能时，先读它的文件，再照着做。', ...enabled.map(skill => `- ${skill.name}：${skill.description}（${skill.path}）`)].join('\n'))
  if (disabled.length) parts.push(`用户关闭了这些技能，不要使用：${disabled.join('、')}`)
  return parts.join('\n\n')
}

/** Whether `path` is in one of `roots`. Links are followed, so a link inside an allowed folder does not open what it points at. */
export function isInside(path, roots) {
  const real = value => { try { return realpathSync.native(value) } catch { return null } } // What does not exist is inside nothing.
  const target = real(path)
  return target !== null && roots.some(root => {
    const base = real(root)
    if (base === null) return false
    const inner = relative(base, target)
    return inner !== '..' && !inner.startsWith(`..${sep}`) && !isAbsolute(inner)
  })
}

function approvalReason({ command, path, url, changes }, title) {
  if (command) return `命令：${command}`
  if (url) return `网址：${url}`
  if (path) return `路径：${path}`
  return changes?.[0]?.path ? `文件：${changes.map(change => change.path).join('、')}` : title
}

/**
 * A subclass gives:
 * - `load()`: ready for a prompt, with the session's current tools and folders;
 * - `release()`: lets the program's side go; the session is resumed by its ID;
 * - `configure(turn)`: the model and mode of the route, plan mode by `turn.plan`;
 * - `prompt(turn, blocks)`: starts the turn's work and ends the turn when it is done;
 * - `deliverSteer(turn, input)`: hands an input to the running turn, `turn.kind` `wake` included;
 * - `stopNative()`: asks the program to stop;
 * - `compactPrompt`: what `prompt` is given to compact the session;
 * - `planOf(turn)`, with plan mode: the plan the turn came up with, in Markdown;
 * - `background`: whether the session still works with no turn, so letting it go would end that;
 * - `stale`: whether the engine has moved on from the program the session runs on;
 * and sets `translator` (program-translator.js) once the session is open.
 */
export class ProgramSession {
  constructor(engine, spec) {
    this.engine = engine
    this.spec = spec
    this.id = null
    // Where the session reaches the partner's tools; closed with the session.
    this.route = null
    this.translator = null
    this.loaded = false
    this.releasing = null
    // Whether the session ever took a prompt.
    this.history = false
    this.turn = null
    this.pending = new Map()
    this.context = null
    this.primed = null
    this.idleTimer = null
    this.limited = false
    this.closed = false
    this.closing = null
  }

  get name() { return this.engine.source.name }
  get timeouts() { return this.engine.timeouts }
  get running() { return this.turn !== null }
  /** Whether something of the turn is still at work, so that silence does not end it. */
  get working() { return this.translator.working }
  get missingMessage() { return `${this.name} 里已经找不到这段对话。伙伴会按聊天记录接上一段新对话，这条消息需要再发一次。` }

  /** Text that goes before the turn's input. */
  preamble() { return [] }
  planOf() { return null }
  /** The session's earlier messages were summarized. */
  compacted() {}

  emit(event) {
    if (this.closed) return
    // A call the user's stop cut off did not fail.
    const cut = event.type === 'message' && event.role === 'tool_result' && event.content.isError && this.turn?.interruptRequested
    this.spec.onEvent(cut ? { ...event, content: { ...event.content, stopped: true } } : event)
  }

  awaitIdle() {
    clearTimeout(this.idleTimer)
    if (this.closed || this.turn || !this.loaded) return
    this.idleTimer = setTimeout(() => {
      if (!this.background) void this.release()
      else this.awaitIdle()
    }, this.timeouts.idle)
    this.idleTimer.unref?.()
  }

  // ── turns ──────────────────────────────────────────────────────────────────

  async stageImages(images) {
    const sent = await fitTurnImages(images, { shrinkImage: this.engine.shrinkImage, engineName: this.name })
    return sent.map(image => ({ type: 'image', mimeType: image.mediaType, data: image.data }))
  }

  stageFiles(files) {
    return writeTurnFiles(this.spec.filesDir, files)
  }

  // `kind`: `turn` (the user's), `wake` (the program went on by itself) or `compaction`.
  // `plan`: whether it plans (EngineRoute.plan), whatever the user switches while it runs.
  newTurn(kind, input = null) {
    const turn = { kind, plan: Boolean(this.spec.currentRoute().plan), key: randomUUID(), inputs: input ? inputsOf(input) : [], opened: false, steers: [], usage: null, context: null, interruptRequested: false, timer: null }
    turn.done = new Promise(resolve => { turn.settle = resolve })
    this.turn = turn
    clearTimeout(this.idleTimer)
    return turn
  }

  send(input) {
    if (this.closed) throw new EngineError('engine-closed', `${this.name} 会话已关闭`)
    let turn = this.turn
    if (turn?.kind === 'wake') {
      // The program began to speak by itself just before; the input goes on with it.
      clearTimeout(turn.timer)
      turn.kind = 'turn'
      turn.adopted = true
      turn.inputs.push(...inputsOf(input))
    } else {
      if (turn) throw new EngineError('engine-busy', `${this.name} 会话正在运行`)
      turn = this.newTurn('turn', input)
      this.emit({ type: 'status', running: true })
    }
    this.openTurn(turn, input).catch(error => this.failTurn(turn, error))
  }

  failTurn(turn, error) {
    if (error?.code === 'native-missing') {
      this.endTurn(turn, 'error', { code: 'native-missing', message: this.missingMessage }, 'native-session-recovery')
      return
    }
    const { fault, ...failure } = this.engine.classify(error)
    if (failure.code === 'ACCOUNT_SIGN_IN_REQUIRED') this.engine.forgetModels()
    this.endTurn(turn, 'error', failure, fault)
  }

  // Whether the turn can start: false when it was stopped meanwhile.
  async ready(turn) {
    await this.load()
    if (this.stoppedBeforeStart(turn)) return false
    await this.configure(turn)
    return !this.stoppedBeforeStart(turn)
  }

  async openTurn(turn, input) {
    if (!await this.ready(turn)) return
    turn.context = this.context
    const blocks = [
      ...this.preamble(turn),
      ...(turn.context ? [textBlock(turn.context)] : []),
      textBlock(clockText(input.timeZone)),
      ...this.inputBlocks(input),
    ]
    turn.opened = true
    this.prompt(turn, blocks)
    for (const steer of turn.steers.splice(0)) this.deliverSteer(turn, steer.input).then(steer.resolve, steer.reject)
  }

  stoppedBeforeStart(turn) {
    if (this.turn !== turn) return true
    if (!turn.interruptRequested) return false
    this.endTurn(turn, 'interrupted')
    return true
  }

  // The user's words with the turn's files and pictures. A leading `/name` of a skill the session brings puts the skill first.
  inputBlocks({ text: words, staged }) {
    const slash = parseLeadingSlash(words?.trim() ?? '')
    const skill = slash && this.spec.skills().enabled.find(row => row.name.toLowerCase() === slash.name.toLowerCase())
    const request = skill ? slash.rest.trim() : words
    const files = staged?.files ?? []
    const said = files.length ? referencedFilesText(files, request, this.name) : request
    return [
      ...(skill ? [textBlock(`用户要你用技能「${skill.name}」（${skill.path}），照下面的内容做：\n\n${skill.content}`)] : []),
      ...(said ? [textBlock(said)] : []),
      ...(staged?.images ?? []),
    ]
  }

  // The program refused the turn's work.
  refuseTurn(turn, error) {
    // The program's side of the session may be what failed: the next turn opens the session again.
    void this.release()
    if (turn.interruptRequested) this.endTurn(turn, 'interrupted')
    else this.failTurn(turn, error)
  }

  // The model has what was put before the user's words, so the next turn does not repeat it.
  handed(turn) {
    if (turn.context && this.context === turn.context) this.context = null
    turn.context = null
  }

  prime(context) {
    if (this.primed === context) return
    this.primed = context
    this.context = context
  }

  async steer(input) {
    const { turn } = this
    if (!turn || turn.interruptRequested) throw new EngineError('steer-refused', TURN_OVER)
    if (turn.kind === 'compaction') throw new EngineError('steer-refused', '正在压缩上下文')
    if (turn.kind === 'wake' || turn.opened) {
      await this.deliverSteer(turn, input)
      return
    }
    await new Promise((resolve, reject) => { turn.steers.push({ input, resolve, reject }) })
  }

  // A turn the program opened by itself is the user's from here on.
  takeOver(turn) {
    clearTimeout(turn.timer)
    turn.kind = 'turn'
    turn.opened = true
  }

  // The model has read an input handed in while the turn ran.
  steered(turn, input) {
    this.translator.flush()
    turn.inputs.push(...inputsOf(input))
    this.emit({ type: 'steered', clientId: input.clientId })
  }

  // A tool call of a turn the program opened by itself has no input of the user's to authorize it.
  currentTurn() {
    const { turn } = this
    if (this.closed || !turn || turn.kind === 'compaction') throw new EngineError('no-turn', NO_TURN)
    return { id: `${this.id}:${turn.key}`, inputs: [...turn.inputs] }
  }

  // The provider refused for its rate limit, and the program tries again by itself after `retryAfterMs`. Other failures it retries are its own affair.
  retrying(message, retryAfterMs) {
    if (this.engine.classify(new Error(message)).code !== 'RATE_LIMIT') return
    this.limited = true
    this.emit({ type: 'limited', ...(retryAfterMs >= 0 ? { retryAfterMs } : {}) })
  }

  // The model answers again.
  gotThrough() {
    if (!this.limited) return
    this.limited = false
    this.emit({ type: 'resumed' })
  }

  // The program answers a stop by ending the turn's work. A turn it opened itself has nothing to end, and one it does
  // not answer in time ends here with its session let go, so nothing it still says reaches a later turn.
  interrupt() {
    const { turn } = this
    if (!turn) return
    turn.interruptRequested = true
    this.cancelInteractions()
    if (turn.kind !== 'wake' && !turn.opened && !turn.adopted) return
    this.stopNative()
    if (turn.kind !== 'wake' && !turn.opened) return
    if (turn.kind === 'wake') {
      this.endTurn(turn, 'interrupted')
      return
    }
    clearTimeout(turn.timer)
    turn.timer = setTimeout(() => {
      if (this.turn !== turn) return
      void this.release()
      this.endTurn(turn, 'interrupted')
    }, this.timeouts.control)
    turn.timer.unref?.()
  }

  async compact() {
    if (this.closed) throw new EngineError('engine-closed', `${this.name} 会话已关闭`)
    if (this.turn) throw new EngineError('compaction-busy', '伙伴正在回答或已在压缩，稍后再试')
    if (!this.history) return { compacted: false }
    const turn = this.newTurn('compaction')
    const open = async () => {
      if (!await this.ready(turn)) return
      turn.opened = true
      this.prompt(turn, this.compactPrompt)
    }
    open().catch(error => this.failTurn(turn, error))
    const { outcome, error } = await turn.done
    if (outcome === 'interrupted') throw new EngineError('compaction-cancelled', '已停止压缩')
    if (outcome === 'error') throw new EngineError(error.code, error.message)
    this.compacted()
    return { compacted: true }
  }

  endTurn(turn, outcome, error, fault) {
    if (this.turn !== turn) return
    clearTimeout(turn.timer)
    this.limited = false
    if (turn.kind === 'compaction') {
      this.turn = null
      turn.settle({ outcome, error })
    } else {
      // A turn that failed while the session was being opened has said nothing.
      this.translator?.finish({ usage: turn.usage, interrupted: outcome === 'interrupted' })
      const plan = turn.plan ? this.planOf(turn)?.trim() : ''
      if (plan) this.translator.message(`plan:${turn.key}`, 'plan', { text: plan })
      for (const steer of turn.steers.splice(0)) steer.reject(new EngineError('steer-refused', TURN_OVER))
      this.turn = null
      this.cancelInteractions()
      this.emit({ type: 'turn-end', outcome, ...(error ? { error } : {}), ...(fault ? { fault } : {}) })
      this.emit({ type: 'status', running: false })
      turn.settle({ outcome, error })
    }
    if (this.turn) return
    // The user's setup was kept or left out, or the program updated, while the turn ran.
    if (this.stale && !this.background) void this.release()
    else this.awaitIdle()
  }

  whenIdle() {
    return this.turn ? this.turn.done : Promise.resolve()
  }

  wake() {
    if (this.turn) return
    this.newTurn('wake')
    this.emit({ type: 'status', running: true })
    this.keepWake()
  }

  // Every sign of life of a turn the program opened puts off its end.
  keepWake(replied = false) {
    const { turn } = this
    if (turn?.kind !== 'wake') return
    clearTimeout(turn.timer)
    turn.timer = null
    if (this.working || this.pending.size) return
    turn.timer = setTimeout(() => this.endTurn(turn, 'completed'), replied ? this.timeouts.quiet : this.timeouts.unanswered)
    turn.timer.unref?.()
  }

  // ── what the program asks ──────────────────────────────────────────────────

  /**
   * Whether a call may run: 'allow', 'reject' or CANCELLED. No answer of the user's is needed for the partner's own
   * tools (each keeps its own rules), for anything under full access unless the turn plans, and for reading what the partner was given: the
   * files of its messages and its skills. Nor for a call of no concern, unless the turn plans. A session that only talks is refused all but the partner's tools.
   * @param {{ id?: string, call: { name: string, arguments: any }, title?: string, own: boolean, concern?: string | null, reads?: string[], asker?: string }} request -
   *   `id`: the call's row in the timeline, when it has one; `own`: a tool of the partner's; `concern`: why it needs an answer, in words for the user, or null when the program's sandbox keeps it from doing more than needs none; `reads`: the paths of a call that only reads files;
   *   `asker`: a line that says who asks, when it is not the partner itself.
   */
  async decide({ id, call, title, own, concern = '', reads = [], asker = '' }) {
    if (this.spec.chatOnly) return own ? 'allow' : 'reject'
    if (own || !this.turn?.plan && (concern === null || this.spec.currentRoute().permission === PERMISSION_FULL)) return 'allow'
    if (reads.length) {
      const given = [this.spec.filesDir, ...this.spec.skills().enabled.map(skill => dirname(skill.path))]
      if (reads.every(path => isInside(path, given))) return 'allow'
    }
    const reason = [asker, concern, approvalReason(call.arguments, title)].filter(Boolean).join('\n')
    const answer = await this.ask({ kind: 'approval', toolName: call.name, ...(reason ? { reason } : {}), ...(id ? { toolUseId: id } : {}) }, { aside: Boolean(asker) })
    return answer === CANCELLED ? CANCELLED : answer.decision === 'allow' ? 'allow' : 'reject'
  }

  // Resolves with the answer, or CANCELLED when the turn stops or the session closes first. `aside`: someone else than
  // the model asks, so what it is saying goes on.
  ask(interaction, { aside = false } = {}) {
    const id = randomUUID()
    if (!aside) this.translator.flush()
    return new Promise(resolve => {
      const settle = (value, outcome, answer) => {
        this.pending.delete(id)
        resolve(value)
        this.emit({ type: 'interaction-settled', id, kind: interaction.kind, outcome, ...(answer ? { answer } : {}) })
      }
      this.pending.set(id, {
        answer: answer => (interaction.kind === 'approval' ? settle(answer, answer.decision === 'allow' ? 'allowed' : 'rejected') : settle(answer, 'answered', answer)),
        cancel: () => settle(CANCELLED, 'cancelled'),
      })
      this.keepWake()
      this.emit({ type: 'interaction', interaction: { id, ...interaction } })
    })
  }

  respond(interactionId, answer) {
    const pending = this.pending.get(interactionId)
    if (!pending) throw new EngineError('not-found', '这项确认已经结束')
    pending.answer(answer)
  }

  cancelInteractions() {
    for (const pending of [...this.pending.values()]) pending.cancel()
  }

  // The process is gone: the session is resumed on the next one. A turn still being opened ends with the error of that.
  exited() {
    this.loaded = false
    clearTimeout(this.idleTimer)
    this.translator?.dropCalls()
    const { turn } = this
    if (turn && (turn.opened || turn.kind === 'wake')) this.endTurn(turn, 'error', { code: `${this.engine.id}-exited`, message: `${this.name} 进程意外退出，这一轮没有完成。再发一条消息会重新连上同一段对话。` })
  }

  close() {
    this.closing ??= this.teardown()
    return this.closing
  }

  // Closing the session stops its running turn, so it does not go on spending the user's quota unseen.
  async teardown() {
    this.cancelInteractions()
    this.closed = true
    this.engine.handles.delete(this)
    if (this.turn) this.endTurn(this.turn, 'interrupted')
    await this.release()
    this.route?.close()
  }
}
