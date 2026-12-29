/** What the library knows of the files on a canvas: whether they are favourites, and the folders they are in. */
import { createStore } from './store.mjs'

export const keyOf = ({ kind, id }) => kind + ':' + id

/**
 * @param {object} options
 * @param {(operation: string, payload: object) => Promise<any>} options.request
 * @param {(kind: string, values?: object) => void} options.say
 * @returns A store: `files` by `kind:id`, `{ favorite, folders }`, null for a file that is not in this library; `folders`, every one of the account, null until read.
 */
export function createMaterials({ request, say }) {
  const store = createStore({ files: {}, folders: null, foldersFailed: false })
  const reading = new Map()
  const put = (key, value) => store.set(({ files }) => ({ files: { ...files, [key]: value } }))
  const change = (key, make) => store.set(({ files }) => files[key] ? { files: { ...files, [key]: { ...files[key], ...make(files[key]) } } } : {})

  /** Reads a file again. What was known stays in sight meanwhile. */
  function read(file) {
    const key = keyOf(file)
    if (!reading.has(key)) reading.set(key, request('canvas/files/read', { kind: file.kind, id: file.id })
      .then(({ favorite, folders }) => put(key, { favorite, folders }), error => { if (error?.code === 'not-found') put(key, null) })
      .finally(() => reading.delete(key)))
    return reading.get(key)
  }
  async function readFolders() {
    try {
      const { folders } = await request('canvas/folders/list', {})
      store.set({ folders, foldersFailed: false })
    } catch { store.set(({ folders }) => ({ foldersFailed: !folders })) }
  }
  return {
    ...store, read, readFolders,
    async favorite(file, on) {
      const key = keyOf(file)
      change(key, () => ({ favorite: on }))
      try { await request('canvas/files/favorite', { kind: file.kind, id: file.id, on }) }
      catch { change(key, () => ({ favorite: !on })); say('favoriteFailed') }
    },
    /** Files go in one by one, so what is in stays in when a later one fails. @returns {Promise<number>} How many did not get in. */
    async store(files, folderId) {
      let failed = 0
      for (const file of files) {
        try {
          await request('canvas/folders/put', { folderId, kind: file.kind, id: file.id, on: true })
          store.set(({ files: known }) => ({ files: { ...known, [keyOf(file)]: { favorite: known[keyOf(file)]?.favorite ?? false, folders: [...new Set([...known[keyOf(file)]?.folders ?? [], folderId])] } } }))
        } catch { failed++ }
      }
      return failed
    },
    /** @returns {Promise<{ id: string, name: string, parentId: string | null }>} */
    async createFolder(name, clientToken) {
      const { folder } = await request('canvas/folders/create', { name, clientToken })
      store.set(({ folders }) => ({ folders: [...folders ?? [], folder] }))
      return folder
    },
  }
}
