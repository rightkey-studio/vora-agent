import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ParseService } from '../packages/dsh-content/dsh/parse-service.js'

// 内容解析 downloads: the Host remembers where each record's files went, keeps that across restarts, and only ever
// shows files it wrote. The resolver child is replaced by a stand-in for its HTTP API.
const root = await mkdtemp(join(tmpdir(), 'dsh-parse-downloads-'))
const downloads = join(root, 'Downloads')
const first = 'a'.repeat(32), second = 'b'.repeat(32)
const revealed = []

function service() {
  const parse = new ParseService({ root, downloads, reveal: async path => { revealed.push(path) } })
  parse.fetch = async path => {
    if (path === '/records') return Response.json({ records: [{ id: first }, { id: second }], moved: {} })
    if (path === '/records/delete') return Response.json({ ok: true })
    if (path.startsWith('/media/')) return new Response('bytes of ' + path)
    throw Error('unexpected request ' + path)
  }
  return parse
}

try {
  let parse = service()
  const before = await parse.dispatch('records')
  assert.deepEqual(before.records.map(record => record.downloads), [[], []], 'a record starts with no downloads')

  const { saved, failed } = await parse.dispatch('export', { files: [{ id: first, media: 0, variant: 0, name: 'clip.mp4' }] })
  assert.equal(failed, 0)
  assert.equal(saved[0], join(downloads, 'clip.mp4'))
  assert.equal(await readFile(saved[0], 'utf8'), `bytes of /media/${first}/0/0`)

  const again = await parse.dispatch('export', { files: [{ id: first, media: 0, variant: 0, name: 'clip.mp4' }] })
  assert.equal(again.saved[0], join(downloads, 'clip (1).mp4'), 'a second download never overwrites the first')

  parse = service()
  const restarted = await parse.dispatch('records')
  assert.deepEqual(restarted.records[0].downloads, [join(downloads, 'clip.mp4'), join(downloads, 'clip (1).mp4')], 'the record still knows its files after a restart, newest last')
  assert.deepEqual(restarted.records[1].downloads, [])

  await parse.dispatch('reveal', { path: join(downloads, 'clip (1).mp4') })
  assert.deepEqual(revealed, [join(downloads, 'clip (1).mp4')])
  await assert.rejects(parse.dispatch('reveal', { path: join(root, 'elsewhere.mp4') }), /找不到这个下载的文件/, 'only files the Host wrote are shown')

  await rm(join(downloads, 'clip.mp4'))
  await assert.rejects(parse.dispatch('reveal', { path: join(downloads, 'clip.mp4') }), /不在下载时的位置/, 'a moved file says so')
  assert.deepEqual((await parse.dispatch('records')).records[0].downloads, [join(downloads, 'clip (1).mp4')], 'and leaves the record')

  await writeFile(join(root, 'parse-downloads.json'), JSON.stringify({ [first]: ['/etc/passwd', downloads + '-evil/x.mp4', join(downloads, 'clip (1).mp4')], 'not-an-id': [join(downloads, 'x')] }))
  parse = service()
  assert.deepEqual((await parse.dispatch('records')).records[0].downloads, [join(downloads, 'clip (1).mp4')], 'a ledger edited by hand cannot point outside the download folder')

  await parse.dispatch('delete', { ids: [first] })
  assert.deepEqual((await parse.dispatch('records')).records[0].downloads, [], 'deleting a record forgets its downloads')

  await writeFile(join(root, 'parse-downloads.json'), '{broken')
  parse = service()
  assert.deepEqual((await parse.dispatch('records')).records[0].downloads, [], 'a damaged ledger reads as empty instead of breaking the list')
} finally {
  await rm(root, { recursive: true, force: true })
}
console.log('content parse downloads passed: remembered per record across restarts, no overwrite, reveal limited to written files, moved files pruned, deletion and damaged ledgers handled')
