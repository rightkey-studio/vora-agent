import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

const configured = process.env.DSH_PLUGINS_HOME
if (configured !== undefined && (!configured.trim() || !isAbsolute(configured))) {
  throw new Error('DSH_PLUGINS_HOME must be an absolute directory')
}
export const PLUGINS_ROOT = resolve(configured ?? join(homedir(), '.dsh-plugins'))
export const DESKTOP_ROOT = join(PLUGINS_ROOT, 'agent-desktop')
