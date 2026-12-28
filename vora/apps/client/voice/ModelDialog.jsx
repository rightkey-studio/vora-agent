/** Downloading the model that recognizes speech on this computer: asked for where it is first needed, and going on while the dialog is closed. */
import React, { useEffect, useRef } from 'react'
import { Button, Dialog, useToast } from '../../../packages/ui/index.jsx'
import { askForModel, downloadModel, readModel, removeModel, useModelState } from './model.mjs'
import './voice.css'

const MB = 1_000_000
const size = bytes => `${Math.round(bytes / MB)} MB`
const labels = {
  zh: {
    title: '下载语音识别模型', about: total => `约 ${total}，只需下载一次。之后在这台电脑上识别，免费，声音不上传。`, ready: '语音输入可以用了',
    loaded: (loaded, total) => `${loaded} / ${total}`, checking: '正在校验', left: loaded => `上次下载到 ${loaded}`,
    offline: '网络断开了，已下载的部分还在', refused: '连不上下载服务，请检查网络后重试', unavailable: '下载来源暂时不可用，请稍后重试', corrupt: '文件不完整，已删除',
    disk: short => `磁盘空间不足，还需要 ${short}`, unwritable: '无法写入磁盘，请检查磁盘和文件夹权限', failed: 'Vora 没有响应，请重试',
    download: '下载', cancel: '取消下载', resume: '继续', retry: '重试', again: '重新下载', close: '关闭',
  },
  en: {
    title: 'Download the speech model', about: total => `About ${total}, downloaded once. Speech is then recognized on this computer, free of charge, and never uploaded.`, ready: 'Voice input is ready',
    loaded: (loaded, total) => `${loaded} / ${total}`, checking: 'Checking', left: loaded => `${loaded} downloaded last time`,
    offline: 'The connection was lost. What was downloaded is kept', refused: 'The download service cannot be reached. Check your network and try again', unavailable: 'The download is unavailable at the moment. Try again later', corrupt: 'The file was damaged and has been removed',
    disk: short => `Not enough disk space. ${short} more is needed`, unwritable: 'The disk cannot be written to. Check the disk and folder permissions', failed: 'Vora did not answer. Try again',
    download: 'Download', cancel: 'Cancel download', resume: 'Resume', retry: 'Retry', again: 'Download again', close: 'Close',
  },
}

/**
 * How the model stands, in words, for the dialog and the settings.
 * @returns {{ busy: boolean, text: string, trouble: string, action: string }} `text` is progress or what is left from last time, `trouble` why it stopped, `action` the name of the button that goes on.
 */
export function tellModel({ model, failed }, lang) {
  const t = labels[lang], { phase, loaded, total, reason, short } = model ?? {}
  const busy = phase === 'downloading' || phase === 'checking'
  const text = phase === 'checking' ? t.checking : phase === 'downloading' ? t.loaded(size(loaded), size(total)) : phase === 'missing' && loaded && !reason ? t.left(size(loaded)) : ''
  const trouble = failed ? t.failed : reason === 'disk' ? t.disk(size(Math.max(MB, short))) : reason === 'offline' && !loaded ? t.refused : t[reason] ?? ''
  const action = failed || ['disk', 'unavailable', 'unwritable'].includes(reason) ? t.retry : reason === 'corrupt' ? t.again : reason === 'offline' ? loaded ? t.resume : t.retry : loaded ? t.resume : t.download
  return { busy, text, trouble, action }
}

function Download({ lang, state }) {
  const t = labels[lang], { model } = state, { busy, text, trouble, action } = tellModel(state, lang)
  return <Dialog open className="voice-model" title={t.title} description={t.about(size(model.total))} closeLabel={t.close} closeButton onOpenChange={open => { if (!open) askForModel(false) }}
    footer={busy ? <Button id="voice-model-cancel" onClick={() => { askForModel(false); void removeModel() }}>{t.cancel}</Button>
      : <Button id="voice-model-download" variant="primary" autoFocus onClick={downloadModel}>{action}</Button>}>
    {(busy || text || trouble) && <div className="voice-model-state">
      {(busy || model.loaded > 0) && <div className="voice-model-bar" role="progressbar" aria-label={t.title} aria-valuemin={0} aria-valuemax={model.total} aria-valuenow={model.loaded}
        aria-valuetext={text}><span style={{ width: `${100 * model.loaded / model.total}%` }} /></div>}
      {trouble ? <small role="alert">{trouble}</small> : <small>{text}</small>}
    </div>}
  </Dialog>
}

/** Mounted once, over the app. */
export function VoiceModel({ lang }) {
  const state = useModelState(), notify = useToast(), before = useRef(null)
  const { model, asking } = state, phase = model?.phase
  useEffect(() => { readModel().catch(() => {}) }, [])
  useEffect(() => {
    if (phase === 'ready') {
      if (['downloading', 'checking'].includes(before.current)) notify(labels[lang].ready)
      askForModel(false)
    }
    before.current = phase
  }, [phase, asking])
  return asking && model && phase !== 'ready' && <Download {...{ lang, state }} />
}
