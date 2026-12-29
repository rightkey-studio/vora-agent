const NAMES = Object.freeze({ dsh: 'DeepSeek Harness', codex: 'ChatGPT', antigravity: 'Antigravity CLI', opencode: 'OpenCode', pi: 'Pi' })

/** What the user knows an engine by. */
export const engineName = id => NAMES[id] ?? id
