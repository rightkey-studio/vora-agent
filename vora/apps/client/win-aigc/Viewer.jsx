/** The selected asset's saved workflow drives the information pane, even after deletion or reconfiguration. */
import { useState } from 'react'
import { Button } from '../../../packages/ui/index.jsx'
import { Viewer, ViewerPicture } from '../../../packages/ui/viewer.jsx'
import { Player } from '../../../packages/ui/player.jsx'
import { placeOf, wordOf, loraName } from './flows.mjs'
import { clock, dayOf, fileOf, givenOf, lasted, lengthOf, LoraFace, lorasOf, Next, promptOf, Shot, Small } from './parts.jsx'

function About({ item, act, close }) {
  const { workflow: flow, params, created_at: at, prompt } = item, loras = lorasOf(item)
  const [open, toggle] = useState(true)
  const rows = [
    ...(flow ? [['工作流', flow.name], ...(flow.model ? [['模型', flow.model.name]] : [])] : []),
    ...(item.width && item.height ? [['尺寸', item.width + '×' + item.height]] : []),
    ...flow?.params.filter(spec => spec.type !== 'loras' && placeOf(spec) !== 'hidden' && Object.hasOwn(params, spec.key) && params[spec.key] !== '')
      .map(spec => [spec.label, wordOf(spec, params[spec.key])]) ?? [],
    ...(item.duration_ms ? [['成片时长', lengthOf(item)]] : []),
    ...(item.finished_at && item.started_at ? [['耗时', lasted(Math.round(item.finished_at - item.started_at))]] : []),
    ['来源', item.origin === 'imported' ? '从电脑导入' : item.source?.by === 'vora' ? 'Vora' : '我'],
  ]
  return <aside className="canvas-about wn-about">
    <small>{dayOf(at)} {clock(at)}</small>
    {prompt && <header><h3><button type="button" aria-expanded={open} aria-label={open ? '收起提示词' : '显示提示词'} onClick={() => toggle(!open)}>提示词</button></h3><Small icon="copy" size={14} label="复制提示词" onClick={() => act.copy(prompt)} /></header>}
    <div className="canvas-about-prompt wn-about-prompt">{prompt && open && <p>{prompt}</p>}
      {givenOf(item).length > 0 && <div className="wn-given">{givenOf(item).map(input => <div key={input.key}><h3>{input.label}</h3><button type="button" className="wn-frame" aria-label={'查看' + input.label} onClick={() => act.look(input.item.id)}><Shot item={input.item} /></button></div>)}</div>}
      {loras.length > 0 && <><h3>LoRA</h3><ul className="wn-used">{loras.map(({ name, weight }, index) => <li key={index}><LoraFace sample={act.loraInfo.get(name)?.sample} /><span>{loraName(name)}</span><small>{weight}</small></li>)}</ul></>}
      <h3>参数</h3><dl className="wn-facts">{rows.map(([name, value], index) => <div key={index}><dt>{name}</dt><dd>{value}</dd></div>)}</dl></div>
    <footer>{item.deleted_at ? <Button variant="primary" onClick={() => act.restore(item)}>恢复成品</Button> : <>{flow && <Button variant="primary" onClick={() => act.again(item)}>再次编辑</Button>}
      {flow && <Small icon="refresh" variant="secondary" label="再来一次" onClick={() => act.repeat(item)} />}
      {item.kind === 'image' && <Next {...{ item, act }} />}
      <Small icon="folderOpen" variant="secondary" label="打开文件位置" onClick={() => act.reveal(item)} />
      <Small icon="trash" variant="secondary" label="删除" onClick={() => { close(); act.remove(item) }} /></>}</footer>
  </aside>
}

/** @param {object} props `items` is what the arrows go through; every card on the page carries `data-work`. */
export function Look({ items, at, go, close, act }) {
  const draw = ({ item }) => item.kind === 'video'
    ? <div className="vora-viewer-player" data-type="video" data-viewed=""><Player src={fileOf(item)} name={promptOf(item)} t={{ play: '播放', pause: '暂停', seek: '进度' }} autoPlay /></div>
    : <ViewerPicture src={fileOf(item)} name={promptOf(item)} size={[item.width, item.height]} />
  const shown = items.find(item => item.id === at)
  return <Viewer items={items.map(item => ({ key: item.id, name: '', item }))} {...{ at, go, close, draw }} origin={id => document.querySelector(`[data-work="${CSS.escape(id)}"]`)}
    side={shown && <About item={shown} {...{ act, close }} />} t={{ close: '关闭', previous: '上一个', next: '下一个' }} />
}
