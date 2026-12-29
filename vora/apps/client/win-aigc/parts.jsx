/** Media and actions shared by generation records and the works gallery. */
import { useEffect, useState } from 'react'
import { Button, Menu, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { MediaPicture } from '../canvas/Picture.jsx'
import { mediaUrl } from './api.mjs'
import { briefOf, issueOf, loraName, placeOf, titleOf } from './flows.mjs'

export const glyph = icon => ['makeImage', 'makeVideo', 'hd', 'image', 'idea', 'paint'].includes(icon) ? icon : 'puzzle'
export const Small = ({ icon, label, size = 16, ...props }) => <Tooltip label={label}><Button size="icon" variant="ghost" aria-label={label} {...props}><Icon name={icon} size={size} /></Button></Tooltip>
export const clock = at => new Date(at * 1000).toTimeString().slice(0, 5)
const day = at => new Date(at).toDateString()
export const dayOf = seconds => dayLabel(seconds * 1000)
const dayLabel = at => day(at) === day(Date.now()) ? '今天' : day(at) === day(Date.now() - 86_400_000) ? '昨天' : `${new Date(at).getMonth() + 1} 月 ${new Date(at).getDate()} 日`
export const lasted = seconds => seconds < 60 ? seconds + ' 秒' : Math.floor(seconds / 60) + ' 分' + (seconds % 60 ? ' ' + seconds % 60 + ' 秒' : '')
export const promptOf = item => item.prompt || (item.workflow ? titleOf(item.workflow) : '从电脑导入')
export const ratioOf = item => item?.width && item?.height ? item.width / item.height : 1
export const lengthOf = item => {
  const seconds = Math.round(item.duration_ms / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
export const fileOf = (item, part = 'file') => mediaUrl(item.id, part, { includeDeleted: Boolean(item.deleted_at) })
export function Shot({ item, playing, original }) {
  const video = item.kind === 'video'
  const src = fileOf(item, original && !video || item.has_thumb === false ? 'file' : 'thumb')
  return <><MediaPicture key={src} src={src} video={video && !item.has_thumb} fallback={<Icon name="alert" size={16} />} />
    {video && playing && <video className="wn-moving" src={fileOf(item)} autoPlay muted loop playsInline />}</>
}

export const nextOf = (item, act) => act.shelves.flatMap(group => group.rows).filter(flow => !issueOf(flow) && flow.inputs.length)
  .map(flow => ({ label: flow.name, icon: glyph(flow.icon), onSelect: () => act.use(item, flow) }))
export function Next({ item, act, size = 16 }) {
  const items = nextOf(item, act)
  if (!items.length) return null
  return <Menu align="end" tooltip="接着做" trigger={<Button size="icon" variant="secondary" aria-label="接着做"><Icon name="arrowRight" size={size} /></Button>} items={items} />
}

export const lorasOf = item => item.params?.[item.workflow?.params.find(spec => spec.type === 'loras')?.key] ?? []
const aside = spec => !['ratio', 'count', 'loras', 'seed'].includes(spec.type)
export function factsOf(item) {
  const { workflow: flow, params } = item
  return { title: titleOf(flow), ratio: params[flow.params.find(spec => spec.type === 'ratio')?.key],
    rest: [...flow.params.filter(spec => aside(spec) && placeOf(spec) === 'main' && Object.hasOwn(params, spec.key)).map(spec => briefOf(spec, params[spec.key])).filter(Boolean),
      ...lorasOf(item).map(row => loraName(row.name))] }
}
export const givenOf = item => item.workflow?.inputs.filter(input => item.inputs[input.key]).map(input => ({
  ...input, item: { id: item.inputs[input.key], kind: 'image', deleted_at: true },
})) ?? []

export const LoraFace = ({ sample }) => sample ? <span className="wn-lora-face"><Shot item={{ kind: 'image', id: sample }} /></span>
  : <span className="wn-lora-face" data-bare=""><Icon name="image" size={18} /></span>
/** Seconds since a moment, while something is waited for. */
export function useWaited(since) {
  const [, tick] = useState(0)
  useEffect(() => { const timer = setInterval(() => tick(count => count + 1), 1000); return () => clearInterval(timer) }, [])
  return Math.max(0, Math.round((Date.now() - since * 1000) / 1000))
}
