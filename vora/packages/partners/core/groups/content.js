// What a group message holds, checked before it is stored: words, attachments, and the kinds a search looks for.
import { isAbsolute } from 'node:path'
import { PartnerError } from '../partners/errors.js'
import { FILES_PER_INPUT, IMAGES_PER_INPUT } from '../partners/attachments.js'
import { assertTextSize } from '../partners/files.js'
import { partnerNameKey } from '../partners/names.js'

export const MESSAGE_KINDS = Object.freeze(['image', 'video', 'link', 'file'])
const VIDEO = /\.(?:mp4|m4v|mov|webm|mkv|avi)$/i
// Full-width punctuation ends a link in Chinese text, where no space follows it.
const LINK = /https?:\/\/[^\s<>"'`()[\]{}（）「」『』【】《》，。；：！？、]+/gi
const FILE_NAME_MAX = 120

/** @returns {string} `text` as a search compares it: width, letter case and invisible characters aside. */
export const folded = text => partnerNameKey(text)

const linksIn = text => [...new Set([...text.matchAll(LINK)].map(([link]) => link.replace(/[.,;:!?]+$/, '')))]

/**
 * @typedef {object} GroupContent
 * @property {string} text
 * @property {{ id: string, mediaType: string, bytes: number, name: string }[]} [images] - stored with the group.
 * @property {({ id: string, bytes: number, name: string } | { path: string, name: string })[]} [files] - stored with the
 *   group, or, from a partner only, one on this computer it names by its absolute path.
 * @property {string[]} [links] - the web addresses in the text.
 */

/**
 * @param {{ text?: string, images?: object[], files?: object[] }} input
 * @param {{ attachments: () => import('../partners/attachments.js').PartnerAttachments, paths?: boolean }} options -
 *   `paths` lets a file be named by its path.
 * @returns {{ content: GroupContent, kinds: string[], searchText: string }}
 */
export function groupContent({ text = '', images = [], files = [] }, { attachments, paths = false }) {
  assertTextSize(text)
  if (!Array.isArray(images) || !Array.isArray(files)) throw new PartnerError('invalid-attachment', '附件列表必须是数组')
  if (images.length > IMAGES_PER_INPUT) throw new PartnerError('too-many-images', `一次最多发送 ${IMAGES_PER_INPUT} 张图片`)
  if (files.length > FILES_PER_INPUT) throw new PartnerError('too-many-files', `一次最多发送 ${FILES_PER_INPUT} 个文件`)
  if (!text.trim() && !images.length && !files.length) throw new PartnerError('empty-message', '消息不能为空')
  const kept = {
    images: images.map(image => attachments().ref(image)),
    files: files.map(file => {
      if (file?.path === undefined) return attachments().fileRef(file)
      if (!paths || typeof file.path !== 'string' || !isAbsolute(file.path) || file.path.includes('\0')) throw new PartnerError('invalid-attachment', '文件位置无效')
      const name = typeof file.name === 'string' && file.name.trim() ? file.name.trim() : file.path.split(/[\\/]/).filter(Boolean).at(-1) ?? file.path
      return { path: file.path, name: [...name].slice(0, FILE_NAME_MAX).join('') }
    }),
    links: linksIn(text),
  }
  const [videos, others] = [kept.files.filter(file => VIDEO.test(file.name)), kept.files.filter(file => !VIDEO.test(file.name))]
  const kinds = MESSAGE_KINDS.filter((kind, index) => [kept.images, videos, kept.links, others][index].length)
  const content = { text: text.trim(), ...Object.fromEntries(Object.entries(kept).filter(([, rows]) => rows.length)) }
  return { content, kinds, searchText: folded([content.text, ...kept.images.map(row => row.name), ...kept.files.map(row => row.name)].join('\n')) }
}

// A clause that says nothing but to stop. Anything else in the message is for whoever answers.
const STOP = /^(?:请|先|都|全部|全都|全|所有人|大家|你们|快|赶紧|马上|立刻|给我|那|就|好了|行了)*(?:停(?:停|下来|下|一下|一停|止|手)?|暂停(?:一下)?|打住|(?:别|不要|不用|先不)(?:再)?(?:做|干|弄|说|聊|讨论|继续|试)(?:下去)?)(?:了|吧|啊|呀|先)*$|^(?:please )?(?:everyone |everybody |all of you |all )?(?:stop|halt|pause)(?: (?:everything|all|it|now|please|working|talking|for now))*$/iu
const STOP_MAX = 60

/** Whether the user tells those in a group to stop. */
export const asksToStop = text => text.length <= STOP_MAX && text.replace(/[@＠]\S+\s?/gu, '').split(/[\n，。！？、；,.!?;~～…]+/u).some(clause => STOP.test(clause.trim().replace(/\s+/gu, ' ')))

const LATIN = /[A-Za-z0-9_]/
/**
 * Whom a text names with an @. The longest name wins where one begins like another; the @ of a mail address names nobody.
 * @param {string} text
 * @param {{ id: string, name: string }[]} members
 * @returns {string[]} their ids, in the order they are first named.
 */
export function mentionsIn(text, members) {
  const chars = [...text]
  const names = members.map(({ id, name }) => ({ id, key: partnerNameKey(name), length: [...name].length })).sort((a, b) => b.length - a.length)
  const found = new Set()
  chars.forEach((char, at) => {
    if (char !== '@' && char !== '＠' || LATIN.test(chars[at - 1] ?? '') && LATIN.test(chars[at + 1] ?? '')) return
    const named = names.find(({ key, length }) => {
      const end = at + 1 + length
      return partnerNameKey(chars.slice(at + 1, end).join('')) === key && !(LATIN.test(chars[end - 1]) && LATIN.test(chars[end] ?? ''))
    })
    if (named) found.add(named.id)
  })
  return [...found]
}
