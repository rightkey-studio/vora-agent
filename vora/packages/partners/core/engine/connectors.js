// What the conductor needs of the host's connectors: the MCP services the user
// connected for the whole app, of which each partner uses those it has on
// (capabilities.js). The host owns their connections, keys and settings page.

/**
 * A tool of a connected service. `execute` resolves to the MCP result, `{ content, isError }`.
 * @typedef {object} ConnectorTool
 * @property {string} name - as the model calls it, unique among the host's connectors.
 * @property {string} title - as the service calls it.
 * @property {string} description
 * @property {object} parameters
 * @property {object} output
 * @property {true} mcp
 * @property {boolean} readOnly - the service says the tool changes nothing.
 * @property {(args: object, call: { signal: AbortSignal }) => Promise<object>} execute
 */

/**
 * @typedef {object} PartnerConnectors
 * @property {() => { id: string, name: string, kind: string, builtin: boolean, status: string, count: number }[]} list
 * @property {(disabled?: string[]) => { id: string, owner: string, trusted: boolean, tool: ConnectorTool }[]} tools - without
 *   those of the connectors named; a `trusted` one asks nothing before it changes something.
 * @property {(listener: () => void) => () => void} onChange
 */

/** A host without connectors. @type {PartnerConnectors} */
export const NO_CONNECTORS = Object.freeze({ list: () => [], tools: () => [], onChange: () => () => {} })
