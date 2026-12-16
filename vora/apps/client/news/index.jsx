/** Full Vora news router, backed by the same Host plugin as the Assistant tools. */
import React, { useRef } from 'react'
import { NewsApp, connect } from 'vora-news:entry'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { useBand } from './Band.jsx'
import { watchChanges } from './watch.mjs'

connect(async (method, payload = {}, signal) => {
  signal?.throwIfAborted()
  const id = crypto.randomUUID()
  const cancel = () => {
    void window.vora.request('desktop/cancel', { id }).catch(error => {
      // The signal remains authoritative when the request or its owning window has closed.
    })
  }
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    const value = await window.vora.request('dsh-news/' + method, payload, id)
    signal?.throwIfAborted()
    return value
  } catch (error) {
    signal?.throwIfAborted()
    throw new ApiError(error?.code)
  } finally { signal?.removeEventListener('abort', cancel) }
})

/** @param {object} props The shell keeps the companion conversation and its active chat. */
export function News({ visible = true }) {
  const ref = useRef(null)
  useBand(ref)
  return <div ref={ref} className="vora-news-page" style={{ width: '100%', height: '100%', minWidth: 0, minHeight: 0 }}>
    <NewsApp active={visible} watchChanges={watchChanges} />
  </div>
}
