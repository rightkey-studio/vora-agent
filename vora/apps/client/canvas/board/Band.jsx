/** What stands at the end of an open canvas's band: the account's credits, sharing, and the way to the conversation. */
import React, { useEffect, useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { CreditIris } from 'vora-account:entry'
import { Icon } from '../../../../packages/icons/index.jsx'
import { Button, MenuHighlight, Segmented, Tooltip } from '../../../../packages/ui/index.jsx'
import { useBoard, usePart } from './context.jsx'
import { createSharing } from './share.mjs'

const RIGHTS = [['prompt', 'text', 'shareSee'], ['download', 'download', 'shareSave'], ['clone', 'duplicate', 'shareClone']]

function Credits() {
  const { generator, account, say } = useBoard()
  const balance = usePart(generator, state => state.balance)
  const [asked, setAsked] = useState(false)
  const read = () => generator.credits().finally(() => setAsked(true))
  useEffect(() => { void read() }, [generator])
  const known = balance !== null
  const shown = known ? balance.toLocaleString('en-US') : asked ? say('creditsUnread') : ''
  return <Tooltip label={known ? say('topUp') : asked ? say('retry') : undefined} side="bottom"><Button variant="ghost" className="board-credits" aria-label={say('boardCredits', { amount: shown })} aria-busy={!known && !asked || undefined}
    onClick={() => known ? account('credits') : void read()}><CreditIris size={16} /><span>{shown}</span></Button></Tooltip>
}

/** Nothing until it is known whether this account may share. */
function Share() {
  const { document, request, say, copyLink, sayAloud } = useBoard()
  const [sharing] = useState(() => createSharing({ canvasId: document.canvasId, request, failed: () => sayAloud('shareFailed') }))
  const share = usePart(sharing, state => state.share)
  useEffect(() => { void sharing.read() }, [sharing])
  if (!share) return null
  if (!share.allowed) return <Tooltip label={say('shareClosed')} side="bottom"><Button aria-disabled="true"><Icon name="share" size={16} />{say('share')}</Button></Tooltip>
  const later = share.on ? undefined : say('shareLater')
  return <Popover.Root onOpenChange={open => { if (open) void sharing.read() }}>
    <Popover.Trigger asChild><Button className="board-share-button" data-on={share.on || undefined}><Icon name="share" size={16} />{say('share')}</Button></Popover.Trigger>
    <Popover.Portal><Popover.Content className="vora-pop vora-menu board-share" side="bottom" align="end" sideOffset={8} collisionPadding={12} aria-label={say('shareTitle')}>
      <MenuHighlight />
      <h2>{say('shareTitle')}</h2>
      <div className="board-share-who"><Icon name={share.on ? 'unlock' : 'lock'} size={16} /><span>{say('shareWho')}</span>
        <Segmented label={say('shareWho')} value={share.on ? 'on' : 'off'} onValueChange={value => sharing.change({ on: value === 'on' })} options={[{ value: 'off', label: say('shareOff') }, { value: 'on', label: say('shareOn') }]} /></div>
      <h3>{say('shareRights')}</h3>
      {RIGHTS.map(([key, icon, name]) => <Tooltip key={key} label={later} side="left"><button type="button" role="switch" className="vora-item" data-menu-row="" aria-checked={share[key]} aria-disabled={!share.on || undefined}
        onClick={() => { if (share.on) sharing.change({ [key]: !share[key] }) }}>
        <Icon name={icon} size={16} /><span>{say(name)}</span><i aria-hidden="true" className="vora-switch vora-item-end" data-state={share[key] ? 'checked' : 'unchecked'}><span /></i></button></Tooltip>)}
      <footer><Tooltip label={share.on ? undefined : say('shareCopyLater')} side="bottom"><Button variant="primary" aria-disabled={!share.on || !share.link || undefined} onClick={() => { if (share.on && share.link) copyLink(share.link) }}>
        <Icon name="link" size={16} />{say('shareCopy')}</Button></Tooltip></footer>
    </Popover.Content></Popover.Portal>
  </Popover.Root>
}

/** @param {{ talk: (() => void) | null }} props `talk` opens the conversation; null while it is open. */
export function BandEnd({ talk }) {
  const { document, say } = useBoard()
  const ready = usePart(document, state => state.phase === 'ready')
  return <div className="canvas-band-end board-band-end">
    {ready && <><Credits /><Share /></>}
    {talk && <Button id="panel-toggle" onClick={talk}><Icon name="message" size={16} />{say('talk')}</Button>}
  </div>
}
