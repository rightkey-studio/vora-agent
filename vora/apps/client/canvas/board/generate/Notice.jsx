/** Why a press came to nothing, at the head of the panel it was made in. */
import React from 'react'
import { Icon } from '../../../../../packages/icons/index.jsx'
import { Button } from '../../../../../packages/ui/index.jsx'
import { still } from '../../../../../packages/ui/motion.mjs'
import { useBoard } from '../context.jsx'
import { credits, lockedOf, placeFor } from './words.mjs'

/** Why a press came to nothing, in words, and what helps. */
export function noticeOf({ reason, need, has, count, limit, model }, { say, account, document, generator, id }) {
  const go = (label, place) => ({ label: say(label), run: () => account(place) })
  if (reason === 'plan') return { words: lockedOf(say, need, model), action: go(need === 'paid' ? 'topUp' : 'upgrade', placeFor(need)) }
  if (reason === 'credits') return { words: has !== null && need > has ? say('creditsShort', { need: credits(need), missing: credits(need - has) }) : say('creditsOut'), action: go('topUp', 'credits') }
  if (reason === 'toolsUnread') return { words: say('hold.toolsUnread'), action: { label: say('retry'), run() { generator.dismiss(id); void generator.readTools() } } }
  if (reason === 'settingsUnread') return { words: say('hold.settingsUnread'), action: { label: say('retry'), run() { generator.dismiss(id); void document.readModels(0) } } }
  return { words: say(reason.startsWith('canvas.') ? reason : 'hold.' + reason, { count, limit }) ?? say('hold.refused') }
}

export function Notice({ words, action, quiet, onClose }) {
  const { say } = useBoard()
  return <div className="board-notice" data-quiet={quiet || undefined} role={quiet ? undefined : 'alert'}><Icon name="alert" size={16} /><p>{words}</p>
    {action && <Button size="sm" onClick={action.run}>{action.label}</Button>}
    {onClose && <button type="button" aria-label={say('close')} onClick={onClose}><Icon name="close" size={14} /></button>}</div>
}

/** The button that was pressed answers a press that came to nothing. */
export const shake = element => { if (!still()) element?.animate([{ translate: '0' }, { translate: '-3px' }, { translate: '3px' }, { translate: '-2px' }, { translate: '0' }], { duration: 320, easing: 'ease-in-out' }) }
