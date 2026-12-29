/** One file of the cloud library at a time, in the shared viewer. */
import React, { useEffect, useState } from 'react'
import { Button, ScrollArea } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { pictureSource } from '../../../packages/client-api/canvas.mjs'
import { Player } from '../../../packages/ui/player.jsx'
import { Viewer as Shell } from '../../../packages/ui/viewer.jsx'
import { Picture } from './Picture.jsx'
import './assets.css'

function Words({ id, t }) {
  const [state, setState] = useState({ text: null, failed: false })
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let live = true
    window.vora.request('canvas/texts/read', { textId: id }).then(({ text }) => { if (live) setState({ text, failed: false }) }, () => { if (live) setState({ text: null, failed: true }) })
    return () => { live = false }
  }, [id, tries])
  if (state.failed) return <div className="canvas-viewer-words" role="alert"><p>{t.textFailed}</p><Button size="sm" onClick={() => { setState({ text: null, failed: false }); setTries(tries + 1) }}>{t.retry}</Button></div>
  return <ScrollArea className="canvas-viewer-words" aria-busy={state.text === null || undefined}><p>{state.text}</p></ScrollArea>
}

/** The tile's thumbnail holds the place until the large picture is there. */
function Still({ tile }) {
  const [ratio, setRatio] = useState(tile.ratio)
  const measure = ({ currentTarget: { naturalWidth, naturalHeight } }) => { if (!ratio && naturalHeight) setRatio(naturalWidth / naturalHeight) }
  return <div className="canvas-viewer-picture" data-viewed="" style={{ '--ratio': ratio ?? 1 }}>
    <Picture asset={tile.asset} size={512} onLoad={measure} />
    <Picture asset={tile.asset} size={2048} over aria-label={tile.name} />
  </div>
}

function Content({ tile, t }) {
  const [failed, setFailed] = useState(false)
  if (tile.type === 'text') return <Words id={tile.source.id} t={t} />
  if (!tile.asset || failed) return <p role="alert">{t.fileFailed}</p>
  if (tile.type !== 'video' && tile.type !== 'audio') return <Still tile={tile} />
  return <div className="vora-viewer-player" data-type={tile.type} data-viewed="">
    {tile.type === 'audio' && <Icon name="music" size={32} />}
    <Player src={pictureSource(tile.asset)} name={tile.name} sound={tile.type === 'audio'} t={t} autoPlay onError={() => setFailed(true)} /></div>
}

/**
 * @param {object} props
 * @param {import('./library.mjs').Tile[]} props.tiles What the arrows go through.
 * @param {string} props.at Key of the tile shown.
 * @param {(key: string) => void} props.go
 * @param {(key: string) => Element | null} props.origin Where a tile is drawn on the page.
 * @param {() => void} props.close
 * @param {React.ReactNode} [props.action] What can be done with the file.
 * @param {React.ReactNode} [props.side] What is known about the file, beside it.
 */
export function Viewer({ tiles, t, ...props }) {
  return <Shell {...props} items={tiles} t={t} draw={tile => <Content tile={tile} t={t} />} />
}
