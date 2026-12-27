/** What a message of a group brings: its pictures and files, opened from the group that has them. */
import React, { useState } from 'react'
import { ReplyFile } from '../conversation/ReplyFile.jsx'
import { Reference } from '../conversation/references.jsx'
import { sameFile } from '../conversation/files.mjs'
import { isImage, isVideo } from './state.mjs'

const payloadOf = (message, attachment) => ({ groupId: message.groupId, messageId: message.id, attachment })
const attachmentOf = file => file.id ? { id: file.id } : { path: file.path }

/** Pictures and videos stand in place, one size each; every other file is its name. */
export function Attached({ message }) {
  const { images = [], files = [] } = message.content
  const [given] = useState(() => new Map())
  // What finds a file stays one object, or it would be looked up at every change of the group.
  const find = (key, attachment) => given.get(key) ?? given.set(key, payloadOf(message, attachment)).get(key)
  const seen = files.filter(file => isImage(file.name) || isVideo(file.name))
  const talks = files.filter(file => file.conversation)
  const others = files.filter(file => !seen.includes(file) && !file.conversation)
  return <>
    {talks.length > 0 && <div className="gc-files">{talks.map(file => <Reference key={file.id} conversation={file.conversation} />)}</div>}
    {others.length > 0 && <div className="gc-files">{others.map(file => <ReplyFile key={file.id ?? file.path} file={find(file.id ?? file.path, attachmentOf(file))} label={file.name} />)}</div>}
    {images.length + seen.length > 0 && <span className="gc-pics">
      {images.map(image => <ReplyFile key={image.id} file={find(image.id, { id: image.id, mediaType: image.mediaType })} label={image.name} alone picture />)}
      {seen.map(file => <ReplyFile key={file.id ?? file.path} file={find(file.id ?? file.path, attachmentOf(file))} label={file.name} alone picture />)}
    </span>}
  </>
}

/** The same while the message is on its way, from what the composer had. */
export const Drafted = ({ images = [], files = [] }) => <>
  {files.length > 0 && <div className="gc-files">{files.map(file => file.conversation ? <Reference key={file.key ?? file.id} conversation={file.conversation} /> : <span key={file.key ?? file.id}>{file.name}</span>)}</div>}
  {images.length > 0 && <span className="gc-pics">{images.map(image => <img key={image.key ?? image.id} className="gc-drafted" alt={image.name} src={'data:' + image.mediaType + ';base64,' + image.data} draggable={false} />)}</span>}
</>

/** What finds the attachment an address in a partner's words names: by its path, else by its name alone. */
export function fileFinder(messageOf) {
  const found = new Map()
  return (messageId, href) => {
    const key = messageId + ' ' + href
    if (!found.has(key)) {
      const message = messageOf(messageId)
      const files = message?.content.files ?? []
      const file = files.find(row => sameFile(href, row.path ?? row.name)) ?? files.find(row => sameFile(href, '/' + row.name))
      found.set(key, file ? payloadOf(message, attachmentOf(file)) : null)
    }
    return found.get(key)
  }
}
