/** 联系我们: what the console keeps for Vora, the same the website shows. Nothing configured, nothing shown; no address is made up. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button, Dialog, useToast } from '../../../packages/ui/index.jsx'
import { Loader } from '../../../packages/ui/loader.jsx'
import './contact.css'

const labels = {
  zh: { title: '联系我们', close: '关闭', copy: '复制', copied: '已复制', copyFailed: '没有复制，请重试', loading: '正在读取联系方式', failed: '联系方式没能读取', empty: '暂时还没有可用的联系方式', noPicture: '二维码没能读取', retry: '重试' },
  en: { title: 'Contact us', close: 'Close', copy: 'Copy', copied: 'Copied', copyFailed: 'Not copied. Try again', loading: 'Reading the contacts', failed: 'The contacts could not be read', empty: 'No contacts yet', noPicture: 'The code could not be read', retry: 'Try again' },
}
const COPIED_MS = 1600

// Shown at once the next time, and read again behind it.
let known = null

/** @param {{ lang: 'zh' | 'en', open: boolean, onOpenChange: (open: boolean) => void }} props */
export function Contact({ lang, open, onOpenChange }) {
  const t = labels[lang]
  const [contacts, setContacts] = useState(known), [failed, setFailed] = useState(false), reading = useRef(false)
  const read = useCallback(async () => {
    if (reading.current) return
    reading.current = true
    setFailed(false)
    try { setContacts(known = await window.vora.request('desktop/contacts', {})) }
    catch (error) { console.error('[contacts]', error); setFailed(true) }
    finally { reading.current = false }
  }, [])
  useEffect(() => { if (open) void read() }, [open, read])
  const emails = contacts?.filter(({ kind }) => kind === 'email') ?? [], codes = contacts?.filter(({ kind }) => kind === 'qr') ?? []
  return <Dialog className="contact" title={t.title} closeLabel={t.close} open={open} onOpenChange={onOpenChange}>
    {contacts?.length ? <>
      {emails.map(item => <Email key={item.code} item={item} t={t} />)}
      {codes.length > 0 && <div className="contact-codes">{codes.map(({ code, label, description, value, image }) => <figure key={code}>
        <span className="contact-picture" data-missing={image ? undefined : ''}>{image ? <img src={image} alt={label} draggable={false} /> : <>{t.noPicture}<Button size="sm" onClick={read}>{t.retry}</Button></>}</span>
        <figcaption><b>{label}</b>{description && <span>{description}</span>}{value && <span>{value}</span>}</figcaption>
      </figure>)}</div>}
    </> : <div className="contact-state">{failed ? <>{t.failed}<Button size="sm" onClick={read}>{t.retry}</Button></> : contacts ? t.empty : <Loader label={t.loading} />}</div>}
  </Dialog>
}

function Email({ item, t }) {
  const [copied, setCopied] = useState(false), notify = useToast()
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])
  return <div className="contact-email">
    <Icon name="mail" size={16} />
    <span><small>{item.label}</small>{item.value}</span>
    <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(item.value).then(() => setCopied(true), () => notify(t.copyFailed))}>{copied ? t.copied : t.copy}</Button>
  </div>
}
