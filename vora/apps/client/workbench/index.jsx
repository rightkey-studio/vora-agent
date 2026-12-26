/** Vora's original Today, Space, Review and customization pages in the independent shell. */
import React, { useRef } from 'react'
import { createWorkbenchApp } from 'vora-workbench:app'
import { createCall } from 'vora-workbench:sync'
import { useBand } from '../product/Band.jsx'
import { watchChanges } from '../product/watch.mjs'
import 'vora-workbench:style'

const call = createCall({
  async call(_channel, method, payload = {}, signal) {
    signal?.throwIfAborted()
    const id = crypto.randomUUID()
    const cancel = () => {
      window.vora.request('desktop/cancel', { id }).catch(() => { /* Window teardown already cancels outstanding requests. */ })
    }
    signal?.addEventListener('abort', cancel, { once: true })
    try {
      const result = await window.vora.request('workbench/' + method, payload, id)
      signal?.throwIfAborted()
      return result
    } catch (error) {
      if (signal?.aborted || error.code === 'cancelled') throw new DOMException('已取消', 'AbortError')
      if (['timeout', 'unknown-outcome'].includes(error.code)) throw new Error('操作结果待确认，请重新打开「任务看板」后检查')
      throw new Error('无法读取任务，请稍后重试')
    } finally { signal?.removeEventListener('abort', cancel) }
  },
})
const Page = createWorkbenchApp({ call, watchChanges })

/** @param {object} props The shell owns companion chat and page visibility. The existing product language is Chinese. */
export function Workbench({ visible = true }) {
  const ref = useRef(null)
  useBand(ref)
  return <div ref={ref} className="vora-workbench-page" lang="zh-CN" style={{ width: '100%', height: '100%', minWidth: 0, minHeight: 0 }}>
    <Page active={visible} />
  </div>
}
