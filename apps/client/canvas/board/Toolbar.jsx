/** The bar at the foot of a canvas. */
import React from 'react'
import { useReactFlow, useStore } from '@xyflow/react'
import { Icon } from '../../../../packages/icons/index.jsx'
import { Button, Menu, Tooltip } from '../../../../packages/ui/index.jsx'
import { still } from '../../../../packages/ui/motion.mjs'
import { useBoard, usePart } from './context.jsx'
import { keysOf } from './keys.mjs'
import { present } from './model/marks.mjs'

/** Everything that can be added, as rows of a menu. A file takes no input, so nothing of this computer is offered after a node. */
export function addItems({ say, actions, pick, link, writes }) {
  const add = kind => () => {
    const made = actions.addNode(kind, link)
    if (kind === 'text') writes(made.id)
  }
  return [
    { label: say('textNode'), icon: 'makeText', keys: keysOf('text'), onSelect: add('text') },
    { label: say('imageNode'), icon: 'makeImage', keys: keysOf('image'), onSelect: add('image') },
    { label: say('videoNode'), icon: 'makeVideo', keys: keysOf('video'), onSelect: add('video') },
    { label: say('addTools'), icon: 'tool', items: [{ label: say('upscale'), icon: 'hd', onSelect: add('upscale') }, { label: say('convert'), icon: 'convert', onSelect: add('convert') }] },
    ...(!link?.nodeId || link.side === 'left' ? [{ separator: true }, { label: say('upload'), icon: 'upload', keys: keysOf('upload'), onSelect: () => pick(link) }] : []),
    ...(!link?.nodeId && actions.canPaste() ? [{ label: say('paste'), icon: 'copy', keys: keysOf('paste'), onSelect: actions.paste }] : []),
  ]
}

function Tool({ icon, label, keys, ...props }) {
  return <Tooltip label={label} keys={keys}><Button size="icon" variant="ghost" aria-label={label} {...props}><Icon name={icon} size={20} /></Button></Tooltip>
}

/** @param {{ fit: () => void, adding: boolean, setAdding: (open: boolean) => void }} props `adding`: its own add menu, which a key opens too. */
export function Toolbar({ fit, adding, setAdding }) {
  const { document, actions, view, preferences, say, pick } = useBoard()
  const { zoomIn, zoomOut, zoomTo } = useReactFlow()
  const zoom = useStore(state => Math.round(state.transform[2] * 100))
  const undo = usePart(document, state => state.undo)
  const redo = usePart(document, state => state.redo)
  const count = usePart(document, state => state.nodes.reduce((sum, node) => sum + (node.selected && present(node) ? 1 : 0), 0))
  const marked = usePart(document, state => state.nodes.some(node => node.data?.mark === 'ok' || node.data?.mark === 'ng'))
  const { tool, hidden } = usePart(view, state => state)
  const { snap, sizing, tidyMode } = usePart(preferences, state => state)
  const quick = { duration: still() ? 0 : 150 }
  const other = tidyMode === 'keep' ? 'relayout' : 'keep'
  return <div className="board-bar" role="toolbar" aria-label={say('tools')}>
    <Menu open={adding} onOpenChange={setAdding} side="top" tooltip={say('add')} items={addItems({ say, actions, pick, writes: id => view.set({ writing: id }) })}
      trigger={<Button size="icon" variant="ghost" aria-label={say('add')}><Icon name="plus" size={20} /></Button>} />
    <Tool icon="cursor" label={say('select')} keys={keysOf('select')} aria-pressed={tool === 'select'} onClick={() => view.set({ tool: 'select' })} />
    <Tool icon="hand" label={say('hand')} keys={keysOf('hand')} aria-pressed={tool === 'hand'} onClick={() => view.set({ tool: 'hand' })} />
    <i aria-hidden="true" />
    <Tool icon="undo" label={say('undo')} keys={keysOf('undo')} aria-disabled={!undo} onClick={() => { if (undo) document.travel(-1) }} />
    <Tool icon="redo" label={say('redo')} keys={keysOf('redo')} aria-disabled={!redo} onClick={() => { if (redo) document.travel(1) }} />
    <i aria-hidden="true" />
    <Tool icon="magnet" label={say('snap')} keys={keysOf('snap')} aria-pressed={snap} onClick={() => preferences.set({ snap: !snap })} />
    <Tool icon="bend" label={say('hideEdges')} aria-pressed={hidden} onClick={() => view.set({ hidden: !hidden })} />
    <Tool icon="tidy" label={count > 1 ? say('tidySelection', { count }) : say('tidy')} keys={keysOf('tidy')} onClick={() => actions.tidy()} />
    <Menu side="top" tooltip={say('more')} trigger={<Button size="icon" variant="ghost" aria-label={say('more')}><Icon name="more" size={20} /></Button>} items={[
      { label: say(other === 'keep' ? 'tidyKeep' : 'tidyRelayout'), icon: 'tidy', onSelect: () => actions.tidy({ mode: other }) },
      ...(marked ? [{ label: say('tidyMarks'), icon: 'tasks', keys: keysOf('tidyMarks'), onSelect: () => actions.tidy({ byMark: true }) }] : []),
      { separator: true },
      { label: say('sizing'), checked: sizing === 'resolution', onSelect: () => preferences.set({ sizing: sizing === 'resolution' ? 'uniform' : 'resolution' }) },
    ]} />
    <i aria-hidden="true" />
    <Tool icon="minus" label={say('zoomOut')} keys={keysOf('zoomOut')} onClick={() => zoomOut(quick)} />
    <Tooltip label={say('resetZoom')} keys={keysOf('zoomReset')}><Button variant="ghost" className="board-zoom" onClick={() => zoomTo(1, quick)}>{zoom}%</Button></Tooltip>
    <Tool icon="plus" label={say('zoomIn')} keys={keysOf('zoomIn')} onClick={() => zoomIn(quick)} />
    <Tool icon="fit" label={say('fit')} keys={keysOf('fit')} onClick={fit} />
  </div>
}
