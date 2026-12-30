/** The page can always install directly. Only a configured default partner can guide it. */
import { useEffect, useRef, useState } from 'react'
import { createDelivery } from '../canvas/handover.mjs'

/** @param {Function} request Desktop bridge. @returns {Promise<string|null>} Vora's chat when it can use the installer. */
export async function guideChat(request) {
  const { partners } = await request('partners/list', {})
  const vora = partners.find(row => row.kind === 'default')
  if (!vora || vora.status === 'paused' || vora.engine?.available === false) return null
  const { apps } = await request('partners/apps', { partnerId: vora.id })
  if (!apps.some(app => app.id === 'win-aigc' && app.enabled)) return null
  const { route, catalog } = await request('partners/model', { chatId: vora.id })
  return (route.model ?? catalog?.fallback?.model) ? vora.id : null
}

/** @param {object} options Shell visibility, conversation and feedback callbacks. @returns {Function|null} A user-initiated handoff. */
export function useInstallGuide({ visible, open, notify, models }) {
  const [chat, set] = useState(null)
  const [deliver] = useState(() => createDelivery(window.vora.request))
  const sending = useRef(false)
  useEffect(() => {
    if (!visible) return
    let version = 0
    function read() {
      const current = ++version
      void guideChat(window.vora.request).catch(() => null).then(id => { if (current === version) set(id) })
    }
    read()
    const stop = models.onAvailability(read)
    window.addEventListener('vora:roster-change', read)
    return () => { version++; stop(); window.removeEventListener('vora:roster-change', read) }
  }, [visible, models])
  return visible && chat ? async () => {
    if (sending.current) return
    sending.current = true
    open(chat)
    try {
      await deliver({ chatId: chat, text: '请带我安装本地 AI 创作环境。先查看安装进度，按页面勾选发起安装确认。如果安装停住了，请帮我看看原因。' })
    } catch {
      notify('请检查 Vora 有没有收到消息。也可以直接在页面安装。')
    } finally { sending.current = false }
  } : null
}
