// A conversation as Markdown: what was said, by whom and when. Steps, thinking and tool calls are left out.
import { conversationLink } from './link.js'

/** Past this many characters the oldest messages are left out, and the text says how many. */
export const TRANSCRIPT_MAX = 2_000_000

const pad = value => String(value).padStart(2, '0')
const time = ms => {
  const date = new Date(ms)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
const oneLine = text => text.replace(/\s+/g, ' ').trim()
const quoted = text => text.split('\n').map(line => `> ${line}`.trimEnd()).join('\n')
const label = text => oneLine(text).replace(/[[\]\\]/g, '\\$&')

function brought({ images = [], files = [] }) {
  return [
    ...images.map(image => `（图片${image.name ? `：${oneLine(image.name)}` : ''}）`),
    ...files.map(file => (file.conversation ? `（对话：[${label(file.conversation.title)}](${conversationLink(file.conversation.id)})）` : `（文件：${oneLine(file.name || '未命名')}）`)),
  ].join('\n')
}

/** @param {object} content - of a message of any chat or group. @returns {string} */
export function spokenText(content) {
  return [content.quote?.text ? quoted(content.quote.text) : '', brought(content), content.text?.trim() ?? ''].filter(Boolean).join('\n\n')
}

/**
 * @typedef {{ by: string, at: number, text: string }} Said
 */
/**
 * @param {{ id: string, title: string, about: string[], said: Said[] }} conversation - `about` is told under the title, a line each.
 * @param {number} [max]
 * @returns {string}
 */
export function transcript({ id, title, about, said }, max = TRANSCRIPT_MAX) {
  const parts = []
  for (const row of said) {
    if (!row.text) continue
    // One speaker's messages in a row stand under one name, as they do in the app.
    const last = parts.at(-1)
    if (last?.by === row.by) last.texts.push(row.text)
    else parts.push({ by: row.by, at: row.at, texts: [row.text] })
  }
  const blocks = parts.map(({ by, at, texts }) => `**${oneLine(by)}** · ${time(at)}\n\n${texts.join('\n\n')}`)
  let from = blocks.length
  for (let room = max; from > 0 && (room -= blocks[from - 1].length) >= 0;) from -= 1
  // The newest is kept whatever its length.
  if (blocks.length) from = Math.min(from, blocks.length - 1)
  const span = parts.length ? [`时间：${time(parts[0].at)} 至 ${time(said.at(-1).at)}`] : []
  return [
    `# ${oneLine(title)}`,
    [...about, ...span, `链接：${conversationLink(id)}`].map(line => `- ${line}`).join('\n'),
    ...(from > 0 ? [`（更早的 ${from} 段没有列出）`] : []),
    ...blocks.slice(from),
  ].join('\n\n') + '\n'
}
