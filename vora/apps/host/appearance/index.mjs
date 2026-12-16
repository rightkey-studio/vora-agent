/** Access only verified raster files created by the theme's content-addressed wallpaper store. */
import { createHash } from 'node:crypto'
import { constants, closeSync, fstatSync, lstatSync, openSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { appearanceOperations } from '../../../packages/client-api/appearance.mjs'
import { failure } from '../state.mjs'
import { hub } from '../hub.mjs'

function checkDirectory(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (stat && (!stat.isDirectory() || stat.isSymbolicLink())) throw failure('access-denied')
}

/**
 * @param {object} options Verified runtime, account-independent Host context and profile home.
 * @returns {Function} Dispatcher using private Hub revisions for appearance writes.
 */
export function createAppearance({ ctx, home, runtime }) {
  const plugins = join(home, 'plugins')
  const theme = join(plugins, 'theme')
  const directory = join(theme, 'wallpapers')
  const load = name => import(pathToFileURL(join(runtime, 'profile/node_modules/@dsh-plugins/dsh-theme/dsh', name + '.js')))
  return async (operation, payload, signal = new AbortController().signal) => {
    if (!Object.hasOwn(appearanceOperations, operation) || !appearanceOperations[operation](payload)) throw failure('invalid-argument')
    const [{ createWallpaperStore, sniffImage }, { UPLOAD_TYPES, UPLOAD_MAX_BYTES, findPreset }] = await Promise.all([load('wallpapers'), load('appearance')])
    signal.throwIfAborted()
    const secure = () => { for (const path of [plugins, theme, directory]) checkDirectory(path) }
    secure()
    const store = createWallpaperStore(directory)
    function read(id) {
      const entry = store.list().find(item => item.id === id)
      if (!entry) throw failure('not-found')
      const fd = openSync(store.path(entry), constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0))
      try {
        const stat = fstatSync(fd)
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > UPLOAD_MAX_BYTES) throw failure('access-denied')
        const bytes = readFileSync(fd)
        if (sniffImage(bytes) !== entry.ext || createHash('sha256').update(bytes).digest('hex').slice(0, 32) !== id) throw failure('access-denied')
        return { mime: UPLOAD_TYPES[entry.ext], bytes }
      } finally {
        closeSync(fd)
      }
    }
    switch (operation) {
      case 'appearance/read': {
        const { mime, bytes } = read(payload.id)
        return { mime, base64: bytes.toString('base64') }
      }
      case 'appearance/upload': {
        const bytes = Buffer.from(payload.base64, 'base64')
        if (!sniffImage(bytes) || bytes.length > UPLOAD_MAX_BYTES) throw failure('invalid-argument')
        const entry = store.save(bytes)
        read(entry.id)
        return entry
      }
      case 'appearance/remove':
        read(payload.id)
        return { removed: store.remove(payload.id) }
      case 'appearance/configure':
      case 'appearance/state': {
        const selected = payload.config?.wallpaper
        if (selected?.startsWith('preset:') && !findPreset(selected.slice(7))) throw failure('invalid-argument')
        if (selected?.startsWith('custom:')) read(selected.slice(7))
        const body = payload.config ? { action: 'save-config', plugin: 'theme', ...payload } : undefined
        const result = await hub(ctx, signal, body)
        const plugin = result.plugins.find(item => item.id === 'theme')
        if (!plugin) throw failure('not-found')
        secure()
        return { plugin, uploads: store.list() }
      }
    }
  }
}
