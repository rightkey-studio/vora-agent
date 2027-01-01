/** Vora account session and RPC dispatcher (zero Cordis or DSH dependencies). */
import { join } from 'node:path'
import { resolveDataHome } from '../data-home/index.mjs'
import { providerName, voraOrigin } from './config.js'
import { loadDevice } from './device.js'
import { mockProvider } from './mock-provider.js'
import { createRpcHandler } from './rpc.js'
import { VoraSession } from './session.js'
import { createVoraProvider } from './vora-provider.js'

export { createRpcHandler } from './rpc.js'
export { VoraSession } from './session.js'
export { mockProvider } from './mock-provider.js'
export { createVoraProvider } from './vora-provider.js'

/**
 * The account's files; the browser only ever sees the public view of what they hold.
 * @param {string} [dataHome]
 * @returns {{ sessionFile: string, deviceFile: string, methodsFile: string, guestFile: string }} `guestFile` is there
 *   while the user has chosen to go on without signing in; signing in or out removes it.
 */
export function resolveAccountPaths(dataHome) {
  const dir = join(resolveDataHome(dataHome), 'vora')
  return {
    sessionFile: join(dir, 'session.json'),
    deviceFile: join(dir, 'device.json'),
    methodsFile: join(dir, 'login-methods.json'),
    guestFile: join(dir, 'guest.json'),
  }
}

export function createProvider({ deviceFile, methodsFile } = resolveAccountPaths(), { withInterface = false } = {}) {
  if (providerName() === 'mock') return mockProvider
  return createVoraProvider({
    origin: voraOrigin(),
    device: () => loadDevice(deviceFile),
    methodsFile,
    withInterface,
    localCompletion: process.env.VORA_LOCAL_AUTH_COMPLETION === '1',
  })
}

/**
 * Create the in-process Vora account service for Vora Host.
 * @param {{ dataHome?: string, provider?: object, onInterface?: (change: object) => void }} [options] `onInterface`
 *   asks for the interface token at sign-in and receives it (session.js).
 * @returns {{ dispatch: Function, session: VoraSession }}
 */
export function createAccount({ dataHome, provider: provided, onInterface } = {}) {
  const paths = resolveAccountPaths(dataHome)
  const provider = provided ?? createProvider(paths, { withInterface: Boolean(onInterface) })
  const session = new VoraSession({ file: paths.sessionFile, guestFile: paths.guestFile, provider, onInterface })
  Promise.resolve(provider.options?.()).catch(() => {})
  const dispatch = createRpcHandler(session)
  return { dispatch, session }
}
