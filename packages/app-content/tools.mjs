import { PARSE_PLATFORM_NAMES, isWorking, progressOf } from './parse-state.mjs'
import { SocialError } from './social-platforms.mjs'

// What the partners do with 内容运营: read the user's Douyin library a page at a time, download links and look through
// what was downloaded. They go through the same commands as the page, so the pacing between Douyin requests and the stop
// on a risk warning hold for both. Signing in, signing out and removing records stay with the user.

const PLATFORM = 'douyin'
const LIST_LIMIT = 20
const TEXT_PREVIEW = 200
const WAIT_MS = 90_000
const POLL_MS = 1000
const TIME = value => value ? new Date(value).toISOString() : undefined
const shorten = text => text.length > TEXT_PREVIEW ? text.slice(0, TEXT_PREVIEW) + '…' : text

function work(row, full = false) {
  return {
    id: row.id, title: shorten(row.title), type: row.type, author: row.author, url: row.sourceUrl, publishedAt: TIME(row.publishedAt),
    likes: row.likeCount, collects: row.collectCount, comments: row.commentCount,
    ...(row.type === 'images' ? { pictures: row.images.length } : {}), ...(full ? { text: row.description } : {}),
  }
}

// What the page calls each state, in one word a partner can branch on.
const stateOf = record => isWorking(record) ? 'running' : record.gone ? 'moved' : record.state

function summary(record) {
  const { content } = record
  return {
    id: record.id, platform: PARSE_PLATFORM_NAMES[record.platform], state: stateOf(record), link: record.input, at: record.updatedAt,
    ...(isWorking(record) ? { progress: progressOf(record).text } : {}),
    ...(record.problem ? { problem: record.problem.message } : {}),
    ...(content ? { title: shorten(content.title || content.text), type: content.kind, author: content.author, url: content.url, publishedAt: TIME(content.publishedAt && content.publishedAt * 1000),
      likes: content.likes, collects: content.collects, comments: content.comments, shares: content.shares, views: content.views } : {}),
  }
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
export function createContentTools({ library, parse, waitMs = WAIT_MS, pollMs = POLL_MS }) {
  async function douyin(command, payload, signal) {
    const status = library.platformStatus(PLATFORM)
    // Asking the platform without a sign-in would only change what the page shows.
    if (!status.hasSavedSession) throw new SocialError('authentication', '还没有登录抖音，请用户到「内容运营」的「素材」里登录')
    try { return await library.dispatch('social/' + command, { platform: PLATFORM, ...payload }, { signal }) } catch (error) {
      if (error?.code === 'authentication') throw new SocialError(error.code, '抖音登录已过期，请用户到「内容运营」的「素材」里重新登录')
      if (error?.code === 'not-found') throw new SocialError(error.code, '先用 content_list_works 读到这件作品，再读它的详情')
      if (error?.code === 'bad-request' && payload.folderId) throw new SocialError(error.code, '先用 content_list_folders 读到这个收藏夹，再读里面的作品')
      if (['rate-limited', 'restricted', 'verification-required'].includes(error?.code)) throw new SocialError(error.code, error.message + '。不要重试，请用户到「内容运营」处理')
      throw error
    }
  }

  const records = async signal => (await parse.dispatch('records', {}, signal)).records
  async function record(id, signal) {
    const found = (await records(signal)).find(row => row.id === id)
    if (!found) throw new SocialError('not-found', '没有这条下载记录，先用 content_list_downloads 查')
    return found
  }

  const detail = async (row, signal) => ({ ...summary(row), text: row.content?.text, topics: row.content?.topics, files: await parse.files(row.id, signal) })

  // A download takes from seconds to minutes. What is still running when the wait ends is read later by its id.
  async function settled(ids, signal) {
    const until = Date.now() + waitMs
    for (;;) {
      const rows = (await records(signal)).filter(row => ids.includes(row.id))
      if (Date.now() >= until || !rows.some(isWorking)) return rows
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
    tool('content_get_work', '读一件抖音作品的完整文案和最新数据。只能读 content_list_works 列出过的作品；其他作品用 content_download 下载它的链接。', {
      id: string('作品 ID'),
    }, ['id'], async ({ id }, signal) => work(await douyin('detail', { id }, signal), true)),
    tool('content_download', '下载抖音、小红书、哔哩哔哩或 TikTok 链接里的无水印图片和视频，存进用户的「下载/Vora」文件夹，同时读到文案、作者和数据。用户发来这些平台的链接或分享文案，要下载、保存，或者要看里面的内容时，直接用它，用户不用提到「内容运营」；不必先查下载记录，已经下载过的不会重复下载。会等下载完成，最多约一分半钟；还在进行的稍后用 content_get_download 查。没能下载时说明原因，请用户到「内容运营」的「下载」里粘贴链接，不要让用户自己找来文件。', {
      text: string('一个或多个链接，也可以是整段分享文案'),
    }, ['text'], async ({ text }, signal) => {
      const { created, existing } = await parse.dispatch('submit', { text }, signal)
      const rows = await settled([...created.map(row => row.id), ...existing], signal)
      return { downloads: await Promise.all(rows.map(async row => ({ ...await detail(row, signal), alreadyDownloaded: existing.includes(row.id) }))) }
    }),
    tool('content_list_downloads', '查「内容运营」里的下载记录，最近的在前。', {
      query: string('标题、文案、作者或链接里的关键词，不填列出全部'),
      state: { type: 'string', enum: ['running', 'done', 'failed'], description: '只看正在下载、已下载或没下载成的' },
      limit: { type: 'integer', minimum: 1, maximum: 100, description: `默认 ${LIST_LIMIT}` },
    }, [], async ({ query = '', state, limit = LIST_LIMIT }, signal) => {
      const words = query.trim().toLowerCase()
      const hits = (await records(signal))
        .filter(row => !words || [row.content?.title, row.content?.text, row.content?.author, row.input].some(value => value?.toLowerCase().includes(words)))
        .filter(row => !state || state === (['running', 'done'].includes(stateOf(row)) ? stateOf(row) : 'failed'))
      return { total: hits.length, downloads: hits.slice(0, limit).map(summary) }
    }),
    tool('content_get_download', '读一条下载记录的完整文案、话题、数据，以及文件在这台电脑上的位置。', {
      id: string('下载记录 ID'),
    }, ['id'], async ({ id }, signal) => detail(await record(id, signal), signal)),
    tool('content_retry_download', '重新下载一条记录：没下载成的、停下的，或文件已被移走的，会补齐缺少的文件。文件都在时会再下载一份。会等它完成。', {
      id: string('下载记录 ID'),
    }, ['id'], async ({ id }, signal) => {
      await parse.dispatch('again', { id }, signal)
      const [row] = await settled([id], signal)
      if (!row) throw new SocialError('not-found', '这条下载记录已经移除')
      return detail(row, signal)
    }),
  ]
}
