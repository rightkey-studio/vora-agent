import { checkArguments } from './arguments.js'

// A partner tool in engine-neutral form, its arguments checked against its own
// declaration before it runs (engines do not all check them).

const OUTPUT = { type: 'object', additionalProperties: true }

/** @returns {import('./interface.js').PartnerTool} */
export function tool(name, description, properties, required, execute) {
  const parameters = { type: 'object', properties, required, additionalProperties: false }
  return {
    name,
    description,
    parameters,
    output: OUTPUT,
    async execute(args, call) {
      call?.signal?.throwIfAborted()
      checkArguments(parameters, args)
      return execute(args, call)
    },
  }
}
