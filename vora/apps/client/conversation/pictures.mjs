/** Which files an answer names and which pictures its tools made. Runs outside a page too: the phone takes this file as it is. */

/** @returns {boolean} Whether an address that passed `replyAddress` names a file rather than a web page or a place in the text. */
export const isFile = address => Boolean(address) && !address.startsWith('#') && !/^(?:https?|ircs?|mailto|xmpp):/iu.test(address)

function plain(address) {
  let text = address.replace(/^file:\/\//iu, '')
  try { text = decodeURIComponent(text) } catch { /* URIError: a name with a bare percent sign. */ }
  return text.replaceAll('\\', '/').replace(/^\.\//u, '')
}

const full = path => /^(?:\/|~\/|[a-z]:\/)/iu.test(path)

/** @returns {boolean} Whether two addresses of one conversation name the same file; a relative one is the end of a full one. */
export function sameFile(one, other) {
  const [a, b] = [plain(one), plain(other)]
  return a === b || full(a) && !full(b) && a.endsWith('/' + b) || full(b) && !full(a) && b.endsWith('/' + a)
}

/** @returns {string[]} Addresses of the pictures an answer puts in its text. */
export const picturesIn = text => [...text.matchAll(/!\[[^\]]*\]\(\s*(?:<([^<>\n]+)>|([^\s()]+(?:\([^\s()]*\)[^\s()]*)*))/gu)].map(([, bracketed, bare]) => bracketed ?? bare)

/**
 * @param {object[]} steps Steps of one piece of work.
 * @param {string[]} shown Addresses the answer after it shows itself.
 * @returns {object[]} Pictures the tools made and the answer does not show.
 */
export function producedImages(steps, shown = []) {
  return steps.flatMap(({ result }) => {
    const { images = [], text = '' } = result?.content ?? {}
    // The engines say where each picture went, one line for each.
    const saved = [...text.matchAll(/图片已保存到 (.+)/gu)].map(([, path]) => path.trim())
    if (saved.length === images.length) return images.filter((_image, index) => !shown.some(address => sameFile(address, saved[index])))
    // Any other tool names its files in words of its own: which picture is which stays open, so all of them have to be there.
    const named = text.match(/[^\s"'`<>()]+\.(?:png|jpe?g|gif|webp)\b/giu) ?? []
    return shown.filter(address => named.some(path => sameFile(address, path))).length < images.length ? images : []
  })
}

/**
 * Files a finished `present` call hands over.
 * @returns {{ messageId: string, href: string }[]} Each file once, with the row that names it.
 */
export function presented(steps) {
  const files = new Map()
  for (const { use, result } of steps) {
    if (use?.content.name !== 'present' || !result || result.content.isError) continue
    let args = use.content.arguments
    if (typeof args === 'string') {
      try { args = JSON.parse(args) } catch { continue }
    }
    if (!Array.isArray(args?.files)) continue
    for (const file of args.files) if (typeof file?.path === 'string') files.set(file.path, { messageId: use.id, href: file.path })
  }
  return [...files.values()]
}
