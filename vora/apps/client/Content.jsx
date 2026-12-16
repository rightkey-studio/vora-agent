/** The original share-link input backed by the same local detector as the content plugin. */
import React, { useLayoutEffect, useRef, useState } from 'react'
import { detectLinks } from '../../packages/dsh-content/dsh/parse-links.js'
import { PLATFORM_MARKS } from '../../packages/dsh-content/dsh/parse-brands.js'
import { Button, ScrollArea } from '../../packages/ui/index.jsx'
import './parse.css'

const words = {
  zh: {
    title: '粘贴分享链接', input: '分享链接', placeholder: '粘贴抖音、小红书、哔哩哔哩或 TikTok 的分享链接',
    error: '没有找到能解析的链接。粘贴抖音、小红书、哔哩哔哩或 TikTok 的分享链接或整段分享文案。',
    submit: '解析', found: '已识别链接', platforms: { douyin: '抖音', xiaohongshu: '小红书', bilibili: '哔哩哔哩', tiktok: 'TikTok' },
  },
  en: {
    title: 'Paste a share link', input: 'Share link', placeholder: 'Paste a Douyin, Xiaohongshu, Bilibili or TikTok link',
    error: 'No supported links found. Paste a share link or the full share text from one of the platforms below.',
    submit: 'Parse', found: 'Recognized links', platforms: { douyin: 'Douyin', xiaohongshu: 'Xiaohongshu', bilibili: 'Bilibili', tiktok: 'TikTok' },
  },
}

function Mark({ platform }) {
  return <img className="org-parse-mark" src={PLATFORM_MARKS[platform]} alt="" width="16" height="16" draggable={false} />
}

/**
 * @param {object} props Locale and visibility for restoring the input height on activation.
 * @returns {React.ReactElement} Share input and local platform matches.
 */
export function Content({ lang, visible }) {
  const t = words[lang]
  const [draft, setDraft] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const input = useRef(null)
  const links = detectLinks(draft)
  const counts = {}
  for (const link of links) counts[link.platform] = (counts[link.platform] ?? 0) + 1
  const invalid = submitted && !links.length
  useLayoutEffect(() => {
    if (!visible) return
    const node = input.current
    const size = () => {
      node.style.height = '0px'
      node.style.height = Math.min(120, node.scrollHeight) + 'px'
    }
    size()
    const observer = new ResizeObserver(size)
    observer.observe(node.parentElement)
    return () => observer.disconnect()
  }, [draft, visible])
  function submit() {
    setSubmitted(true)
    if (!links.length) input.current.focus()
  }
  return <ScrollArea className="share-stage">
    <div className="org-parse-hero"><div className="org-parse-hero-inner">
      <h2>{t.title}</h2>
      <div className="org-parse-paste" data-big="" data-invalid={invalid || undefined}>
        <textarea id="parse-input" ref={input} rows={1} value={draft} aria-label={t.input}
          aria-invalid={invalid} aria-describedby={invalid ? 'parse-error' : undefined}
          placeholder={t.placeholder} onChange={event => { setDraft(event.target.value); setSubmitted(false) }}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              submit()
            }
          }} />
        <div className="org-parse-chips">{Object.entries(counts).map(([platform, count]) =>
          <span key={platform} className="org-parse-chip"><Mark platform={platform} />{t.platforms[platform]}{count > 1 && ' ×' + count}</span>)}</div>
        <Button id="parse-submit" className="org-parse-go" variant="primary" disabled={!draft.trim()} onClick={submit}>
          {t.submit}{links.length > 1 && ' ' + links.length}<kbd aria-hidden="true">↵</kbd>
        </Button>
        {invalid && <div id="parse-error" role="alert" className="org-parse-field-error">{t.error}</div>}
      </div>
      <div className="org-parse-platforms">{Object.entries(t.platforms).map(([id, label]) =>
        <span key={id}><Mark platform={id} />{label}</span>)}</div>
      {submitted && links.length > 0 && <div role="status" className="found-links">
        <strong>{t.found} <span className="vora-number">{links.length}</span></strong>
        {links.map(link => <p key={link.at}>{link.url}</p>)}
      </div>}
    </div></div>
  </ScrollArea>
}
