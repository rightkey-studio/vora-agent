import { readOwnedText, writeTextAtomic } from '../partners/files.js'

// The user's choices about the partners' local Codex, kept across restarts.
// `disconnected`: the user disconnected the partners from it; finding Codex
// again never undoes that, and Codex's own sign-in stays untouched (Cindy's
// provider-settings rule for the local Codex connection). `ownConfig`: partner
// threads keep the user's own Codex setup (plugins, hooks, MCP servers,
// memories); off by default, so a partner keeps to its own memory (KB-251).
// A file that cannot be understood counts as connected and isolated.
export class CodexConnection {
  constructor(path) {
    this.path = path
  }

  read() {
    try {
      const value = JSON.parse(readOwnedText(this.path) ?? 'null')
      return { disconnected: value?.disconnected === true, ownConfig: value?.ownConfig === true }
    } catch {
      return { disconnected: false, ownConfig: false }
    }
  }

  write(changes) {
    writeTextAtomic(this.path, `${JSON.stringify({ ...this.read(), ...changes })}\n`)
  }

  get disconnected() { return this.read().disconnected }
  set disconnected(value) { this.write({ disconnected: value }) }

  get ownConfig() { return this.read().ownConfig }
  set ownConfig(value) { this.write({ ownConfig: value }) }
}
