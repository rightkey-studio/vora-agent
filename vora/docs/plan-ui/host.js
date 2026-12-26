/** Stands in for the desktop process: the plan files the workspace reads. Imported before the product's own modules, which take `window.vora` as they load. */
export const files = new Map()
const answers = {
  'reply-files/read': ({ path }) => ({ kind: 'text', text: files.get(path) ?? '', version: '1', revision: '1' }),
  'automation/progress': () => ({ jobs: [], history: [] }),
}
window.vora = { request: async (method, payload) => answers[method]?.(payload) ?? {} }
