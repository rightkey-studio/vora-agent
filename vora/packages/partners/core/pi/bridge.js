// Runs inside Pi, as its extension: gives it the user's keys and the partner's
// tools, keeps what the partner is told current, and asks Vora before each
// tool call. The engine writes this file beside its data (engine.js), so it
// imports nothing of Vora's.

import { readFileSync } from 'node:fs'

const setup = JSON.parse(process.env.VORA_PI_SETUP)
// The keys are in it, and every command Pi runs gets this environment.
delete process.env.VORA_PI_SETUP

export default function vora(pi) {
  // Tells the engine that this file is loaded (get_commands).
  pi.registerCommand('vora', { description: 'Runs inside Vora', handler: async () => {} })
  for (const { id, config } of setup.providers) pi.registerProvider(id, config)
  if (setup.mcp) pi.registerMcpServer(setup.mcp.name, setup.mcp.config)
  pi.on('before_agent_start', event => {
    if (setup.system !== undefined) event.systemPromptOptions.forceSystemPrompt = setup.system
    // Read again for each run, so what changed since the session was opened counts.
    if (setup.instructions) event.systemPromptOptions.sections.partner = readFileSync(setup.instructions, 'utf8')
  })
  // A closed dialog answers false, and Pi blocks a call whose handler throws: without an answer nothing runs.
  pi.on('tool_call', async (event, ctx) => {
    const allowed = await ctx.ui.confirm('vora:call', JSON.stringify({ id: event.toolCallId, name: event.toolName, input: event.input }))
    return allowed ? undefined : { block: true, reason: 'The user did not allow this call.' }
  })
}
