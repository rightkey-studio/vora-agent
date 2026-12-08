import { current } from '../runtime.js'
import { sha256 } from '../lib/ids.js'
import { guardedFetch } from '../lib/http-fetch.js'
import { paidRequest, ProviderRejectedError, rejectReceivedResponse } from './receipts.js'
import { json, parse } from '../store.js'
export function embeddingsAvailable() {
  const { settings: s } = current()
  return Boolean(s.modelCallsEnabled && s.embeddingKey && s.embeddingBaseUrl && s.embeddingModel)
}
export function cosine(a, b) {
  if (a.length !== b.length) return 0
  let dot = 0,
    x = 0,
    y = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    x += a[i] ** 2
    y += b[i] ** 2
  }
  return x && y ? dot / Math.sqrt(x * y) : 0
}
export async function ensureEmbeddings(items) {
  const { store, settings: s } = current(),
    vectors = new Map()
  if (!embeddingsAvailable()) return vectors
  const model = s.embeddingBaseUrl + '/' + s.embeddingModel
  const missing = items.filter((it) => {
    const old = store.one(
      'SELECT * FROM embeddings WHERE identity=? AND model=? AND text_hash=?',
      it.id,
      model,
      sha256(it.text),
    )
    if (old) vectors.set(it.id, parse(old.vector))
    return !old
  })
  for (let start = 0; start < missing.length; start += 32) {
    const batch = missing.slice(start, start + 32)
    const receipt = await paidRequest(
      {
        service: 'embedding',
        model,
        purpose: 'embedding',
        subject: batch.map((it) => it.id).join(','),
        identity: { model, texts: batch.map((it) => it.text) },
        requestSummary: { model, count: batch.length },
      },
      async () => {
        const res = await guardedFetch(s.embeddingBaseUrl.replace(/\/$/, '') + '/embeddings', {
          method: 'POST',
          maxRedirects: 0,
          timeoutMs: 60000,
          headers: { 'content-type': 'application/json', authorization: `Bearer ${s.embeddingKey}` },
          body: json({
            model: s.embeddingModel,
            input: batch.map((it) => it.text),
            encoding_format: 'float',
          }),
        })
        if (res.status !== 200)
          throw new ProviderRejectedError(
            `Embedding HTTP ${res.status}`,
            res.status,
            res.status === 429 || res.status >= 500,
          )
        const response = JSON.parse(res.text())
        return { response, usage: response.usage }
      },
    )
    const data = receipt.response.data
    if (
      !Array.isArray(data) ||
      data.length !== batch.length ||
      data.some(
        (it, i) =>
          it.index !== i ||
          !Array.isArray(it.embedding) ||
          !it.embedding.length ||
          it.embedding.length > 16384 ||
          it.embedding.some((x) => !Number.isFinite(x)),
      )
    ) {
      rejectReceivedResponse(receipt.receiptId, Error('Embedding 响应格式无效'))
      throw Error('Embedding 响应格式无效')
    }
    store.transaction(() => {
      batch.forEach((it, i) => {
        store.run(
          'INSERT INTO embeddings VALUES (?,?,?,?) ON CONFLICT(identity) DO UPDATE SET model=excluded.model,text_hash=excluded.text_hash,vector=excluded.vector',
          it.id,
          model,
          sha256(it.text),
          json(data[i].embedding),
        )
        vectors.set(it.id, data[i].embedding)
      })
      store.completeReceipt(receipt.receiptId)
    })
  }
  return vectors
}
