/** The built-in 技能地图 page in the independent shell. */
import React, { useRef } from 'react'
import { createSkillMapApp } from 'vora-skill-map:app'
import { createCall } from 'vora-skill-map:model'
import { useBand } from '../product/Band.jsx'
import 'vora-skill-map:style'

const call = createCall(async (method, payload, signal) => {
  signal?.throwIfAborted()
  const id = crypto.randomUUID()
  const cancel = () => {
    window.vora.request('desktop/cancel', { id }).catch(() => { /* Window teardown already cancels outstanding requests. */ })
  }
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    const result = await window.vora.request('skill-map/' + method, payload, id)
    signal?.throwIfAborted()
    return result
  } catch (error) {
    if (signal?.aborted || error.code === 'cancelled') throw new DOMException('已取消', 'AbortError')
    if (['timeout', 'unknown-outcome'].includes(error.code)) throw new Error('操作结果待确认，请刷新后检查')
    throw new Error('无法连接技能地图，请稍后重试')
  } finally { signal?.removeEventListener('abort', cancel) }
})
const Page = createSkillMapApp({ call })

/** @param {object} props The shell owns companion chat and page visibility. The page copy is Chinese. */
export function SkillMap({ visible = true }) {
  const ref = useRef(null)
  useBand(ref)
  return <div ref={ref} className="vora-skill-map-page" lang="zh-CN" style={{ width: '100%', height: '100%', minWidth: 0, minHeight: 0 }}>
    <Page active={visible} />
  </div>
}
