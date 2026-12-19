/** Vora account session and RPC dispatcher (zero Cordis or DSH dependencies). */
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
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

function resolveAccountPaths(pluginsRoot = process.env.DSH_PLUGINS_HOME) {
  if (pluginsRoot !== undefined && (!pluginsRoot.trim() || !isAbsolute(pluginsRoot))) {
    throw new Error('DSH_PLUGINS_HOME must be an absolute directory')
  }
  const root = resolve(pluginsRoot ?? join(homedir(), '.dsh-plugins'))
  const dir = join(root, 'vora')
  return {
    sessionFile: join(dir, 'session.json'),
    deviceFile: join(dir, 'device.json'),
    methodsFile: join(dir, 'login-methods.json'),
    guestFile: join(dir, 'guest.json'),
  }
}

export function createProvider({ deviceFile, methodsFile } = resolveAccountPaths()) {
  if (providerName() === 'mock') return mockProvider
  return createVoraProvider({
    origin: voraOrigin(),
    device: loadDevice(deviceFile),
    methodsFile,
    localCompletion: process.env.VORA_LOCAL_AUTH_COMPLETION === '1',
  })
}

/**
 * Create the in-process Vora account service for Vora Host.
 * @param {{ pluginsRoot?: string, provider?: object }} [options]
 * @returns {{ dispatch: Function, session: VoraSession }}
 */
export function createAccount({ pluginsRoot, provider: provided } = {}) {
  const paths = resolveAccountPaths(pluginsRoot)
  const provider = provided ?? createProvider(paths)
  const session = new VoraSession({ file: paths.sessionFile, guestFile: paths.guestFile, provider })
  Promise.resolve(provider.options?.()).catch(() => {})
  const dispatch = createRpcHandler(session)
  return { dispatch, session }
}
