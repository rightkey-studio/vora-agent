/** The question mark that says what MOSS is, whose it is, and what reaches it: wherever the user first meets the name. */
import React from 'react'
import { About } from '../../../packages/ui/guide.jsx'
import { useToast } from '../../../packages/ui/index.jsx'

/** Where a key is made. */
export const PLATFORM = 'https://platform.moss.cn'
const labels = {
  zh: { title: '什么是 MOSS？', failed: '没能打开网页', links: [['官网', 'https://www.moss.cn'], ['获取密钥', PLATFORM]], text: [
    'MOSS 是上海模思智能的 AI 模型服务，团队出自复旦大学 OpenMOSS 和上海创智学院。它不是 Vora 的产品。',
    'Vora 用它做实时通话，语音输入也可以选它。用到时，你的声音会发给 MOSS；通话还会带上伙伴的设定、你的资料和最近的聊天。',
    '要填你自己的 MOSS 密钥，费用由 MOSS 从你的账户里扣。',
  ] },
  en: { title: 'What is MOSS?', failed: 'The page could not be opened', links: [['Website', 'https://www.moss.cn'], ['Get a key', PLATFORM]], text: [
    'MOSS is an AI model service by MOSI in Shanghai, a team from OpenMOSS at Fudan University and the Shanghai Innovation Institute. It is not a Vora product.',
    'Vora uses it for live calls, and for voice input if you choose so. Your voice is then sent to MOSS. A call also sends the partner’s settings, your profile and recent messages.',
    'It takes your own MOSS key, and MOSS charges your own account.',
  ] },
}

export function MossAbout({ lang }) {
  const t = labels[lang], notify = useToast()
  return <About title={t.title} label={t.title} paragraphs={t.text} links={t.links}
    onOpen={url => { window.vora.request('desktop/openExternal', { url }).catch(() => notify(t.failed)) }} />
}
