import { PARSE_PLATFORM_NAMES, mediaOf } from './parse-state.mjs'
import { SocialError } from './social-platforms.mjs'

// What the partners do with 内容运营: read the user's Douyin library a page at a time, parse links, read what was
// parsed and download files. They go through the same commands as the page, so the pacing between Douyin requests and
// the stop on a risk warning hold for both. Signing in, signing out and deleting records stay with the user.

const PLATFORM = 'douyin'
const LIST_LIMIT = 20
const TEXT_PREVIEW = 200
const PARSE_WAIT_MS = 90_000
const PARSE_POLL_MS = 1000
const TIME = value => value ? new Date(value).toISOString() : undefined
const running = record => record.state === 'parsing' || record.state === 'saving'
const shorten = text => text.length > TEXT_PREVIEW ? text.slice(0, TEXT_PREVIEW) + '…' : text

function work(row, full = false) {
  return {
    id: row.id, title: shorten(row.title), type: row.type, author: row.author, url: row.sourceUrl, publishedAt: TIME(row.publishedAt),
    likes: row.likeCount, collects: row.collectCount, comments: row.commentCount,
    ...(row.type === 'images' ? { pictures: row.images.length } : {}), ...(full ? { text: row.description } : {}),
  }
}

function summary(record) {
  const { content } = record
  return {
    recordId: record.id, platform: PARSE_PLATFORM_NAMES[record.platform], state: record.state, link: record.input, parsedAt: record.createdAt,
    ...(record.problem ? { problem: record.problem.message } : {}),
    ...(content ? { title: shorten(content.title || content.text), type: content.kind, author: content.author, url: content.url, publishedAt: TIME(content.publishedAt && content.publishedAt * 1000),
      likes: content.likes, collects: content.collects, comments: content.comments, shares: content.shares, views: content.views } : {}),
  }
}

// The files the page offers for a record: each view with the motion of a live photo. A cover that repeats a video is left out.
function filesOf(record) {
  return mediaOf(record).views.flatMap(view => [view.index, view.live]).filter(index => index !== undefined).map(index => {
    const { type, default: variant, variants, width, height, durationMs, saved } = record.media[index]
    const file = variants[variant]
    return { file: index, type, name: file?.filename, width: file?.width || width, height: file?.height || height, bytes: file?.size, ...(durationMs ? { seconds: Math.round(durationMs / 1000) } : {}), saved }
  })
}

function detail(record) {
  return { ...summary(record), text: record.content?.text, topics: record.content?.topics, files: filesOf(record), downloads: record.downloads }
}

function tool(name, description, properties, required, execute) {
  return {
    name, description, parameters: { type: 'object', properties, required, additionalProperties: false },
    async execute(args, call) {
      call.signal.throwIfAborted()
      return execute(args, call.signal)
    },
  }
}

const string = description => ({ type: 'string', description })
const invalid = message => new SocialError('bad-request', message)

/**
 * @param {{ library: import('./social-library.mjs').SocialLibrary, parse: import('./parse-service.mjs').ParseService, waitMs?: number, pollMs?: number }} options
 * @returns {object[]} Engine-neutral tools for the App capabilities.
 */
export function createContentTools({ library, parse, waitMs = PARSE_WAIT_MS, pollMs = PARSE_POLL_MS }) {
  async function douyin(command, payload, signal) {
    const status = library.platformStatus(PLATFORM)
    // Asking the platform without a sign-in would only change what the page shows.
    if (!status.hasSavedSession) throw new SocialError('authentication', '还没有登录抖音，请用户打开「内容运营」扫码登录')
    try { return await library.dispatch('social/' + command, { platform: PLATFORM, ...payload }, { signal }) } catch (error) {
      if (error?.code === 'authentication') throw new SocialError(error.code, '抖音登录已失效，请用户打开「内容运营」重新扫码登录')
      if (error?.code === 'not-found') throw new SocialError(error.code, '先用 content_list_works 读到这件作品，再读它的详情')
      if (error?.code === 'bad-request' && payload.folderId) throw new SocialError(error.code, '先用 content_list_folders 读到这个收藏夹，再读里面的作品')
      if (['rate-limited', 'restricted', 'verification-required'].includes(error?.code)) throw new SocialError(error.code, error.message + '。不要重试，请用户到「内容运营」处理')
      throw error
    }
  }

  const records = async signal => (await parse.dispatch('records', {}, signal)).records
  async function record(id, signal) {
    const found = (await records(signal)).find(row => row.id === id)
    if (!found) throw new SocialError('not-found', '没有这条解析记录，先用 content_list_records 查')
    return found
  }

  // Parsing takes from seconds to minutes. What is still running when the wait ends is read later by its id.
  async function settled(ids, signal) {
    const until = Date.now() + waitMs
    for (;;) {
      const rows = (await records(signal)).filter(row => ids.includes(row.id))
      if (Date.now() >= until || !rows.some(running)) return rows
      await new Promise((resolve, reject) => {
        const stop = () => { clearTimeout(timer); reject(signal.reason) }
        const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve() }, pollMs)
        signal.addEventListener('abort', stop, { once: true })
      })
    }
  }

  return [
    tool('content_list_folders', '列出用户抖音账号的收藏夹，一次一页。返回收藏夹 ID、名称和作品数；nextCursor 有值时可以继续读下一页。', {
      cursor: string('上一页返回的 nextCursor，第一页不填'),
    }, [], async ({ cursor }, signal) => {
      const page = await douyin('folders', { cursor }, signal)
      return { folders: page.items.map(({ id, name, count }) => ({ id, name, count })), nextCursor: page.hasMore ? page.cursor : null }
    }),
    tool('content_list_works', '读用户在抖音喜欢、收藏或某个收藏夹里的作品，一次一页。需要更多时再读下一页，不要一口气读完：抖音会限制频繁读取。', {
      source: { type: 'string', enum: ['likes', 'favorites', 'folder'], description: 'likes 喜欢，favorites 全部收藏，folder 某个收藏夹' },
      folderId: string('source 是 folder 时必填，来自 content_list_folders'),
      cursor: string('上一页返回的 nextCursor，第一页不填'),
    }, ['source'], async ({ source, folderId, cursor }, signal) => {
      if ((source === 'folder') !== Boolean(folderId)) throw invalid('source 是 folder 时要填 folderId，其他时候不填')
      const page = await douyin('works', { scope: source, folderId, cursor }, signal)
      return { works: page.items.map(row => work(row)), nextCursor: page.hasMore ? page.cursor : null }
    }),
    tool('content_get_work', '读一件抖音作品的完整文案和最新数据。只能读 content_list_works 列出过的作品；其他作品用 content_parse_links 解析它的链接。', {
      id: string('作品 ID'),
    }, ['id'], async ({ id }, signal) => work(await douyin('detail', { id }, signal), true)),
    tool('content_parse_links', '解析抖音、小红书、哔哩哔哩或 TikTok 的分享链接，得到文案、作者、数据和无水印的图片视频，保存在「内容运营」的解析记录里。会等解析完成，最多约一分半钟；还在进行的稍后用 content_get_record 查。', {
      text: string('一个或多个链接，也可以是整段分享文案'),
    }, ['text'], async ({ text }, signal) => {
      const { created, existing } = await parse.dispatch('submit', { text }, signal)
      const rows = await settled([...created.map(row => row.id), ...existing], signal)
      return { records: rows.map(row => ({ ...summary(row), alreadyParsed: existing.includes(row.id) })) }
    }),
    tool('content_list_records', '查「内容运营」里的解析记录，最近的在前。', {
      query: string('标题、文案、作者或链接里的关键词，不填列出全部'),
      state: { type: 'string', enum: ['running', 'done', 'failed'], description: '只看正在解析、已完成或没成功的' },
      limit: { type: 'integer', minimum: 1, maximum: 100, description: `默认 ${LIST_LIMIT}` },
    }, [], async ({ query = '', state, limit = LIST_LIMIT }, signal) => {
      const words = query.trim().toLowerCase()
      const hits = (await records(signal))
        .filter(row => !words || [row.content?.title, row.content?.text, row.content?.author, row.input].some(value => value?.toLowerCase().includes(words)))
        .filter(row => !state || state === (running(row) ? 'running' : row.state === 'failed' ? 'failed' : 'done'))
      return { total: hits.length, records: hits.slice(0, limit).map(summary) }
    }),
    tool('content_get_record', '读一条解析记录的完整文案、话题、数据和文件清单，以及已经下载到哪里。', {
      recordId: string('解析记录 ID'),
    }, ['recordId'], async ({ recordId }, signal) => detail(await record(recordId, signal))),
    tool('content_retry_record', '重新解析一条记录：上次没成功，或者要读最新的数据。会等它完成。', {
      recordId: string('解析记录 ID'),
    }, ['recordId'], async ({ recordId }, signal) => {
      await parse.dispatch('reread', { id: recordId }, signal)
      const [row] = await settled([recordId], signal)
      if (!row) throw new SocialError('not-found', '这条解析记录已经删除')
      return detail(row)
    }),
    tool('content_download', '把解析记录里的图片和视频下载到用户的「下载」文件夹，返回保存的位置。不会覆盖已有的文件。', {
      recordId: string('解析记录 ID'),
      files: { type: 'array', items: { type: 'integer', minimum: 0 }, minItems: 1, maxItems: 200, description: 'content_get_record 里的 file 编号，不填下载全部' },
    }, ['recordId'], async ({ recordId, files }, signal) => {
      const found = await record(recordId, signal)
      const offered = filesOf(found)
      const chosen = files ? [...new Set(files)].map(index => offered.find(row => row.file === index)) : offered
      if (chosen.includes(undefined)) throw invalid('没有这个文件编号，用 content_get_record 查看文件清单')
      if (!chosen.length) throw invalid(running(found) ? '还在解析，完成后再下载' : '这条记录没有可以下载的文件')
      return parse.dispatch('export', { files: chosen.map(({ file, name }) => ({ id: recordId, media: file, variant: found.media[file].default, name: name ?? '' })) }, signal)
    }),
  ]
}
