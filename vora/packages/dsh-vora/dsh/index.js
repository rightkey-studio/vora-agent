import { providerName, voraOrigin } from './config.js'
import { RPC_CHANNEL } from './contract.js'
import { loadDevice } from './device.js'
import { gateBootRows } from './gate-boot.js'
import { mockProvider } from './mock-provider.js'
import { DEVICE_FILE, GUEST_FILE, METHODS_FILE, SESSION_FILE } from './paths.js'
import { createRpcHandler } from './rpc.js'
import { VoraSession } from './session.js'
import { createVoraProvider } from './vora-provider.js'

export const name = 'dsh-vora'
// connection.register reads webServer from the owner Context, which Cordis only allows for declared dependencies (KB-109).
export const inject = ['connection', 'webServer']

export function createProvider() {
  if (providerName() === 'mock') return mockProvider
  return createVoraProvider({
    origin: voraOrigin(), device: loadDevice(DEVICE_FILE), methodsFile: METHODS_FILE,
    localCompletion: process.env.VORA_LOCAL_AUTH_COMPLETION === '1',
  })
}

// The second argument is Cordis' plugin config (none is declared); checks pass a provider through it.
export function apply(ctx, config) {
  const provider = config?.provider ?? createProvider()
  const session = new VoraSession({ file: SESSION_FILE, guestFile: GUEST_FILE, provider })
  // Ask Vora which ways in it offers while the Host starts, so the first page does not wait on it.
  Promise.resolve(provider.options?.()).catch(() => {})
  const handler = createRpcHandler(session)
  ctx.provide?.('voraAccount', { dispatch: handler })
  ctx.connection.register(ctx, RPC_CHANNEL, handler)
  // Every page starts on the entry stage, signed in or not: the stage is the splash too, and only the live half knows
  // when the session is read. Desktop collects the table once per Host and runs it after its own Loading page.
  ctx.on('webserver/index-inject', (table) => { table.push(...gateBootRows()) })
}
