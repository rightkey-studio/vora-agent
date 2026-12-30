/** Generation readiness stays tied to the engine checks. A managed startup can accept queued images. */
import { useState } from 'react'
import { Button } from '../../../packages/ui/index.jsx'
import { SettingItem } from '../../../packages/ui/settings.jsx'
import { About } from '../../../packages/ui/guide.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { Popup } from '../canvas/board/generate/Popup.jsx'
import { installing, modelsOf, pending, progress } from './environment.mjs'

export const check = (doctor, id) => doctor?.checks.find(row => row.id === id)
export const ready = doctor => doctor?.capabilities.image.available || doctor?.capabilities.video.available
export const opening = env => env?.comfy === 'starting' && env.items.comfy.owned
export const connected = pc => pc.status?.engines.comfyui?.available ?? check(pc.doctor, 'comfyui')?.status === 'ok'
export function reason({ doctor, error, status }, flow, env) {
  if (error) return error
  const assets = check(doctor, 'assets_dir')
  if (assets?.status === 'blocked') return assets.message
  if (flow.engine === 'comfyui' && opening(env)) return ''
  if (!doctor) return '正在检查生成环境'
  if (flow.engine === 'comfyui' && env?.comfy === 'failed') return env.error
  const engine = status?.engines[flow.engine]
  if (engine && !engine.available) return engine.message
  const probe = check(doctor, flow.engine)
  if (!doctor.capabilities[flow.kind].available) return probe?.status === 'blocked' ? probe.message
    : flow.kind === 'video' ? '视频组件还没准备好' : '图片模型还没准备好'
  const installed = check(doctor, 'comfyui_workflows')?.details.ready_workflows
  if (flow.engine === 'comfyui' && installed && !installed.includes(flow.id)) return '这个工作流缺少节点或模型'
  return ''
}

function standing(pc, env) {
  if (pc.error || env?.runtime?.state === 'failed') return ['运行环境没准备好', 'error']
  if (env?.status === 'failed') return [env.peak > env.free ? '硬盘不够' : '安装停住了', 'warn']
  if (env?.status === 'running') {
    const task = pending(env)[0]
    return [task?.state === 'downloading' ? '正在下载 ' + Math.floor(progress(task).part * 100) + '%' : '正在安装', 'busy', true]
  }
  if (env?.status === 'paused') return ['下载已暂停', 'warn']
  if (pc.checking || !pc.doctor || opening(env)) return ['正在检查', 'busy']
  if (check(pc.doctor, 'assets_dir')?.status === 'blocked') return ['作品文件夹不可用', 'error']
  if (env?.items.comfy.installed && !connected(pc)) return ['ComfyUI 没打开', 'warn']
  if (!ready(pc.doctor)) return ['还没装好', 'warn']
  if (pc.status?.paused) return ['队列已暂停', 'warn']
  if (pc.waiting) return [pc.waiting.includes('显存') ? '显卡被占用' : '等待其他任务', 'warn']
  return pc.status?.queue.running ? ['正在生成', 'busy'] : ['正常', 'ok']
}

export function What({ item, notify }) {
  return <About title={item.name} label={item.name + '是什么'} paragraphs={[item.name === 'ComfyUI'
    ? '在这台电脑上运行的开源图片生成程序。Vora 单独安装官方版本，不会改动你已有的程序。'
    : '在这台电脑上生成视频的程序，要配 MiniMax-H3 模型。', item.license]}
    links={[[item.name + ' 许可', item.terms]]} onOpen={url => window.vora.request('desktop/openExternal', { url }).catch(() => notify('无法打开许可页面'))} />
}

export function gpuInfo(pc) {
  const gpu = pc.status?.gpu ?? pc.doctor?.gpu
  const row = check(pc.doctor, 'platform_gpu')
  return { gpu, name: gpu?.name || row?.message || '正在检查显卡', advice: row?.status === 'warning' && row.hint }
}

const Gigabytes = ({ used, total }) => <div className="wn-memory"><p><span>显存</span><span>{used.toFixed(1)} / {+total.toFixed(1)} GB</span></p><i><b style={{ width: used / total * 100 + '%' }} data-high={used / total > 0.9 || undefined} /></i></div>

export function Gpu({ pc, act, quick }) {
  const [busy, wait] = useState(false)
  const { gpu, name, advice } = gpuInfo(pc)
  const engine = pc.status?.engines.comfyui
  const disabled = !pc.status || !connected(pc) || pc.status.queue.running > 0 ||
    engine?.details?.queue_running > 0 || engine?.details?.queue_pending > 0
  return <div className={quick ? 'wn-gpu' : 'we-gpu'}><div><b>{name}</b>
    <Button size="sm" busy={busy} disabled={disabled} onClick={async () => {
      wait(true)
      try { await act.release() } finally { wait(false) }
    }}>释放显存</Button></div>
    {gpu?.used_mib != null && gpu.total_gb > 0 && <Gigabytes used={gpu.used_mib / 1024} total={gpu.total_gb} />}
    {pc.waiting && !pc.status?.paused && <p>{pc.waiting}</p>}
    {advice && <p>{advice} {!quick && <Button size="sm" variant="ghost" onClick={act.canvas}>改用画布</Button>}</p>}
  </div>
}

export function Quick({ pc, act, close }) {
  const { env } = act.setup
  const queue = pc.status && pc.status.queue.running + pc.status.queue.queued
  const go = () => { close(); act.place() }
  const row = (name, icon, ids, ok, label, unavailable) => {
    const task = env && installing(env) && pending(env).find(task => ids.includes(task.id))
    const action = (!ok && !task || task?.error) && { label: task ? '去处理' : '去安装', run: go }
    return <SettingItem mark={<Icon name={icon} size={16} />} name={name} sub={task && progress(task).words}
      status={task ? [task.error ? '需要处理' : task.state === 'paused' ? '已暂停' : '正在安装', task.error ? 'warn' : 'off'] :
        ok ? [label, 'ok'] : [unavailable || '还没安装', unavailable ? 'warn' : 'off']}
      action={opening(env) && ids[0] === 'comfy' ? undefined : action || undefined} />
  }
  const imageIds = env ? modelsOf(env, 'comfy') : []
  const available = check(pc.doctor, 'comfyui_workflows')?.details.ready_workflows
  const count = new Set(pc.options?.workflows.filter(flow => flow.kind === 'image' && flow.model &&
    (available?.includes(flow.id) ?? env?.items[flow.model.id]?.installed)).map(flow => flow.model.id)).size
  return <>
    {pc.error && <p role="alert">{pc.error}</p>}
    {pc.doctor && <><Gpu {...{ pc, act }} quick /><div className="wn-parts">
      {row('ComfyUI', 'makeImage', ['comfy'], connected(pc), '已连接', opening(env) ? '正在打开' : env?.items.comfy.installed && '没有打开')}
      {row('图片模型', 'model', imageIds, pc.doctor.capabilities.image.available, count ? count + ' 个可用' : '已就绪')}
      {row('Tela', 'makeVideo', ['tela', 'minimax_h3'], pc.doctor.capabilities.video.available, '已就绪', env?.items.tela.installed && '需要处理')}
    </div></>}
    <footer className="wn-queue">{pc.status && <><span>{queue ? '队列里有 ' + queue + ' 个' : '队列是空的'}</span>
      <Button size="sm" onClick={() => act.pause(!pc.status.paused)}>{pc.status.paused ? '继续' : '暂停队列'}</Button></>}
      <Button size="sm" onClick={go}>管理环境</Button></footer>
  </>
}

export function Pill({ pc, act }) {
  const [words, tone, told] = standing(pc, act.setup.env)
  return <Popup label="环境" value={words} end sheet="wn-computer" chip="board-chip wn-state"
    face={<><i data-tone={tone} aria-hidden="true" /><span>环境</span>{(told || ['warn', 'error'].includes(tone)) && <small>{words}</small>}</>}>
    {close => <Quick {...{ pc, act, close }} />}</Popup>
}

export function Intro({ canvas }) {
  return <div className="wn-start"><section className="wn-prepare wn-problem"><Icon name="alert" size={22} /><h2>只能在 Windows 上用</h2>
    <p>建议使用至少有 12 GB 显存的 NVIDIA 显卡。在 Mac 上可以用画布，在云端生成。</p>
    <Button variant="primary" onClick={canvas}>打开画布</Button>
  </section></div>
}
