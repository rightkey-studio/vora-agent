/** Node readable to Web stream conversion for media the page can abandon at any moment. */

/**
 * Expose a Node readable as a Web stream that reads one chunk per request, so an unread stream holds
 * no more than the source's own buffer. Cancelling the Web stream destroys the source.
 *
 * `Readable.toWeb` pushes from `data` events: a chunk already queued when the source is destroyed
 * still reaches the closed stream, and the resulting exception ends the process because no caller is
 * on its stack. Here every read settles inside `pull`, where the stream discards a late result.
 * @param {import('node:stream').Readable} source Unread source; the returned stream owns it.
 * @returns {ReadableStream<Uint8Array>} Source failures reject the next read.
 */
export function toWebStream(source) {
  const chunks = source[Symbol.asyncIterator]()
  // The iterator listens for errors only once reading starts; it still reports one raised before that.
  source.on('error', () => {})
  return new ReadableStream({
    async pull(controller) {
      const { done, value } = await chunks.next()
      if (done) controller.close()
      else controller.enqueue(value)
    },
    cancel() { source.destroy() },
  }, { highWaterMark: 0 })
}
