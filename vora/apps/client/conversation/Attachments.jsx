/** What goes along with the message being written, for the `attachments` place of the composer. */
import React, { useState } from 'react'
import { Button, Dialog, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { Files } from './Cards.mjs'

const drawLocal = image => <img className="pc-thumb" alt={image.name} src={'data:' + image.mediaType + ';base64,' + image.data} />

/**
 * @param {object} props
 * @param {object} props.t Page copy: `remove`, `preview`, `closePreview` and `image`.
 * @param {object[]} props.files Files other than pictures.
 * @param {object[]} props.images Pictures; a click shows one large.
 * @param {object[]} [props.references] Things of the cloud library, drawn by `drawReference`.
 * @param {(patch: { files?: object[], images?: object[], references?: object[] }) => void} props.onChange Told the list that is left when something is removed.
 * @param {(image: object) => React.ReactNode} [props.draw] Draws a picture that is not held as data.
 * @param {(reference: object) => React.ReactNode} [props.drawReference]
 * @param {boolean} [props.busy] Nothing can be removed while the message is on its way.
 */
export function Attachments({ t, files, images, references = [], onChange, draw, drawReference, busy }) {
  const [preview, setPreview] = useState(null)
  const slot = (field, list, item, picture) => <span key={field + item.key} className="pc-thumb-slot">
    {picture}
    <Tooltip label={t.remove}><Button size="icon" className="pc-thumb-remove" aria-label={t.remove + ' ' + item.name} disabled={busy}
      onClick={() => onChange({ [field]: list.filter(other => other !== item) })}><Icon name="close" size={12} /></Button></Tooltip>
  </span>
  const open = item => event => {
    const src = event.currentTarget.querySelector('img')?.src
    if (src) setPreview({ src, name: item.name })
  }
  return <>
    {files.length + images.length + references.length > 0 && <div className="pc-attachments">
      <Files files={files} busy={busy} onRemove={item => onChange({ files: files.filter(file => file !== item) })} />
      {images.length + references.length > 0 && <div className="pc-thumbs">
        {references.map(item => slot('references', references, item, drawReference(item)))}
        {images.map(item => slot('images', images, item, <button type="button" className="pc-thumb-open" aria-label={t.preview + ' ' + item.name} onClick={open(item)}>
          {item.kind === 'stored' ? draw(item) : drawLocal(item)}</button>))}
      </div>}
    </div>}
    {preview && <Dialog open className="image-preview" title={preview.name || t.image} closeLabel={t.closePreview}
      onOpenChange={next => { if (!next) setPreview(null) }}><img alt={preview.name} src={preview.src} /></Dialog>}
  </>
}
