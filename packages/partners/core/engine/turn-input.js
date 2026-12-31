// What an engine that runs an official program (Codex, Antigravity) makes of a
// partner's identity and of one turn's input. Modified from Cindy's CodexAgent
// (Apache-2.0, Copyright 2026 XD Inc.; see NOTICE): the runtime-instructions
// item, the referenced paths and the leading slash are ported from TypeScript
// to JavaScript and shared between the engines.

import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { EngineError } from './interface.js'

const INSTRUCTIONS_MARKER = '<!-- teammate-runtime-context:'
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
// Cindy's last-mile shrink (image-resizer.ts): a still picture over this many
// bytes is shrunk before it reaches the model; the timeline keeps the original.
export const IMAGE_SHRINK_BYTES = 500_000
/** The long edge in pixels a shrunk picture is fitted within. */
export const IMAGE_EDGE = 1568
const FILE_HASH_LENGTH = 16

/** The partner's identity as one text: persona, memory, then the main assistant's rules or the task's project. */
export function partnerInstructions(prompt) {
  return [prompt.persona, prompt.memory, prompt.mainRules, prompt.project].filter(Boolean).join('\n\n')
}

/** Changed instructions for a session that keeps its earlier ones: the text says that it replaces them. */
export function replacedInstructions(instructions) {
  const marker = `${INSTRUCTIONS_MARKER}${createHash('sha256').update(instructions).digest('hex')} -->`
  return `${marker}\nCurrent teammate runtime instructions replace earlier host-provided teammate operating instructions and capability snapshots. Conversation history remains intact.\n\n${instructions}`
}

// The clock of a turn (interface.js): the time when the turn opens, in the
// zone of the device the input was written on, else the host's, said so.
export function clockText(timeZone, now = new Date()) {
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const reading = new Intl.DateTimeFormat('zh-CN', { timeZone: zone, dateStyle: 'full', timeStyle: 'short', hourCycle: 'h23' }).format(now)
  const note = timeZone ? '' : '（这是电脑所在时区；用户设备的时区未知，涉及日期时先向用户确认）'
  return `<current-time time-zone="${zone}">${reading}${note}</current-time>`
}

/** Whose words an input is and what they let tools do (EngineInput.inputs), for EngineTurn.inputs. */
export const inputsOf = ({ text, inputs }) => [...inputs ?? [{ text, grants: { userTask: true, todo: true } }]]

/** A leading `/name` and the rest of the text, or null. */
export function parseLeadingSlash(value) {
  const match = /^\/([^\s/]+)(?:\s+([\s\S]*))?$/.exec(value)
  return match ? { name: match[1], rest: match[2] ?? '' } : null
}

/**
 * The turn's pictures ready to send; large still ones are shrunk where the host can (B-003).
 * @param {import('./interface.js').EngineImage[]} images
 * @param {{ shrinkImage: ((image: { mediaType: string, data: string }) => Promise<{ mediaType: string, data: string }>) | null, engineName: string }} options
 */
export async function fitTurnImages(images, { shrinkImage, engineName }) {
  for (const image of images) {
    if (!IMAGE_TYPES.has(image.mediaType) || typeof image.data !== 'string' || !image.data) throw new EngineError('invalid-image', `图片无法发送：${engineName} 不接受 ${image.mediaType} 格式`)
  }
  const large = image => image.mediaType !== 'image/gif' && Buffer.byteLength(image.data, 'base64') > IMAGE_SHRINK_BYTES
  return Promise.all(images.map(image => (shrinkImage && large(image) ? shrinkImage(image) : image)))
}

/** Cindy's text for a turn with files: each file by name and path, then the user's words to `agent`. */
export function referencedFilesText(files, request, agent) {
  const lines = ['# Files mentioned by the user:', '', ...files.flatMap(file => [`## ${file.name}: ${file.path}`, '']).slice(0, -1)]
  if (request) lines.push('', `## My request for ${agent}:`, request)
  return lines.join('\n')
}

// A file name as one path segment: separators, control characters and a
// leading dot (a hidden file, `..`) go.
function fileNameOf(name) {
  const cleaned = String(name ?? '').replace(/[\u0000-\u001f\u007f/\\:]/g, '_').replace(/^\.+/, '').trim()
  return cleaned || 'file'
}

// A directory the partner itself can write in is checked, not trusted:
// a link planted there must not carry the user's files elsewhere.
async function ownDirectory(path) {
  await mkdir(path, { recursive: true, mode: 0o700 })
  const stat = await lstat(path)
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new EngineError('invalid-file', '文件无法发送：伙伴工作目录里的附件位置不是普通目录')
}

/**
 * Writes a turn's files byte for byte into the session's files directory, each
 * under the head of its content hash and its own name, for the model to read
 * by a name that says what it is. A rename puts each in place, so a link
 * planted at its name is replaced, not written through.
 * @param {string} root - `spec.filesDir`.
 * @param {{ data: Buffer, name?: string }[]} files
 * @returns {Promise<{ name: string, path: string }[]>}
 */
export async function writeTurnFiles(root, files) {
  await ownDirectory(root)
  const staged = []
  for (const file of files) {
    const name = fileNameOf(file.name)
    const directory = join(root, createHash('sha256').update(file.data).digest('hex').slice(0, FILE_HASH_LENGTH))
    await ownDirectory(directory)
    const path = join(directory, name)
    const temp = join(directory, `.${randomUUID()}.tmp`)
    try {
      await writeFile(temp, file.data, { flag: 'wx', mode: 0o600 })
      await rename(temp, path)
    } catch (error) {
      await rm(temp, { force: true })
      throw new EngineError('invalid-file', `文件无法发送：${error.message}`, { cause: error })
    }
    staged.push({ name, path })
  }
  return staged
}
