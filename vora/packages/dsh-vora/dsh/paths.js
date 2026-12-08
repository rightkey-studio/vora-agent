import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

const configured = process.env.DSH_PLUGINS_HOME
if (configured !== undefined && (!configured.trim() || !isAbsolute(configured))) {
  throw new Error('DSH_PLUGINS_HOME must be an absolute directory')
}
export const PLUGINS_ROOT = resolve(configured ?? join(homedir(), '.dsh-plugins'))
// Host-private: the browser only ever sees the public view (system-architecture §2.1).
export const SESSION_FILE = join(PLUGINS_ROOT, 'vora', 'session.json')
export const DEVICE_FILE = join(PLUGINS_ROOT, 'vora', 'device.json')
export const METHODS_FILE = join(PLUGINS_ROOT, 'vora', 'login-methods.json')
// Present while the user has chosen to go on without signing in; signing in or out removes it.
export const GUEST_FILE = join(PLUGINS_ROOT, 'vora', 'guest.json')
