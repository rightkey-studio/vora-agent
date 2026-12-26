const NAMES = Object.freeze({ dsh: 'DSH', codex: 'ChatGPT', antigravity: 'Antigravity', opencode: 'OpenCode', pi: 'Pi' })

/** What the user knows an engine by. */
export const engineName = id => NAMES[id] ?? id
