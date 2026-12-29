/** Local engine availability and setup. Only explicit user actions reconfigure an engine. */
import { useState } from 'react'
import { Button, Dialog, Input } from '../../../packages/ui/index.jsx'
import { SettingItem, SettingRow } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { Popup } from '../canvas/board/generate/Popup.jsx'
import { call } from './api.mjs'
import { Small } from './parts.jsx'

const check = (doctor, id) => doctor?.checks.find(row => row.id === id)
const available = (pc, kind) => {
  const part = pc.doctor.capabilities[kind]
  return part.available && pc.status?.engines[part.engine]?.available !== false
}
const blocked = (doctor, id) => check(doctor, id)?.status === 'blocked'
const gigabytes = value => value.toFixed(1) + ' GB'
const queueSize = status => status.queue.running + status.queue.queued
export const ready = doctor => doctor?.capabilities.image.available || doctor?.capabilities.video.available
export function reason({ doctor, error, status }, flow) {
  if (error) return error
  if (!doctor) return '正在启动生成核心'
  const needed = flow.engine
  const engine = status?.engines[needed]
  if (engine && !engine.available) return engine.message
  if (blocked(doctor, 'platform_gpu')) return check(doctor, 'platform_gpu').message
  if (blocked(doctor, 'assets_dir')) return check(doctor, 'assets_dir').message
  if (!doctor.capabilities[flow.kind].available) return check(doctor, needed)?.message && blocked(doctor, needed) ? check(doctor, needed).message
    : flow.kind === 'video' ? '视频组件还没准备好' : '图片模型还没准备好'
  const installed = check(doctor, 'comfyui_workflows')?.details.ready_workflows
  if (needed === 'comfyui' && installed && !installed.includes(flow.id)) return '这个工作流缺少节点或模型'
  return ''
}

function standing(pc) {
  const { error, doctor, status, checking, waiting } = pc
  if (checking) return ['正在检查', 'busy']
  if (error) return ['核心没启动', 'error']
  if (!status || !doctor) return ['正在启动', 'busy']
  if (blocked(doctor, 'platform_gpu')) return [check(doctor, 'platform_gpu').reason_code === 'vram_too_small' ? '显存不够' : '显卡不可用', 'error']
  if (blocked(doctor, 'assets_dir')) return ['作品文件夹不可用', 'error']
  if (status.paused) return ['已暂停', 'warn']
  if (waiting) return [waiting.includes('显存') ? '显卡被占用' : '等待其他任务', 'warn']
  if (queueSize(status)) return ['正在生成 ' + queueSize(status) + ' 个', 'busy']
  if (!available(pc, 'image') && !available(pc, 'video')) return ['还不能生成', 'warn']
  return [available(pc, 'image') ? available(pc, 'video') ? '可以生成' : '可以生图' : '可以做视频', 'ok']
}

const Gigabytes = ({ used, total }) => <div className="wn-memory"><p><span>显存</span><span>{used.toFixed(1)} / {+total.toFixed(1)} GB</span></p><i><b style={{ width: used / total * 100 + '%' }} data-high={used / total > 0.9 || undefined} /></i></div>
const FIELDS = [
  { key: 'comfyuiUrl', label: 'ComfyUI 地址', placeholder: '留空时使用 http://127.0.0.1:8000' },
  { key: 'comfyuiDir', label: 'ComfyUI 安装目录', placeholder: '也可以填共享模型根目录，用来打开模型文件夹' },
  { key: 'telaBin', label: 'Tela 程序', placeholder: '留空时自动查找 tela.exe' },
  { key: 'telaModelsDir', label: 'H3 模型目录', placeholder: '留空时使用系统变量 TELA_MODELS' },
  { key: 'assetsDir', label: '成品目录' },
]

export function Settings({ settings, close, act }) {
  const [values, setValues] = useState(settings.values), [busy, setBusy] = useState(false), [error, setError] = useState(null)
  async function save() {
    setBusy(true)
    try {
      await call('settings/update', { values })
      close()
      act.notify('设置已保存')
      act.recheck()
    } catch (failure) { setError(failure) }
    finally { setBusy(false) }
  }
  return <Dialog open title="引擎设置" className="wn-settings" onOpenChange={value => { if (!value && !busy) close() }}
    footer={<><Button disabled={busy} onClick={close}>取消</Button><Button variant="primary" busy={busy} onClick={save}>保存</Button></>}>
    {error && !error.details?.field && <p role="alert">{error.message}</p>}
    {FIELDS.map(({ key, label, placeholder }, index) => {
      const message = error?.details?.field === key && error.message
      return <SettingRow key={key} label={label} error={message}><Input aria-label={label} autoFocus={!index} aria-invalid={Boolean(message)}
        placeholder={key === 'assetsDir' ? '默认：' + settings.defaultAssetsDir : placeholder} disabled={busy} value={values[key]}
        onChange={event => { setError(null); setValues({ ...values, [key]: event.target.value }) }} /></SettingRow>
    })}
  </Dialog>
}

function Missing({ row, act }) {
  const missing = row?.details?.missing
  if (!missing?.length) return row && row.status !== 'ok' ? <p>{row.message} {row.hint}</p> : null
  const engine = row.id === 'tela' ? 'tela' : 'comfyui'
  const files = new Map()
  for (const part of missing) {
    const name = part.type === 'node' ? part.message : part.filename || part.name || part.message
    files.set(JSON.stringify([name, part.target_dir]), { name, folder: part.target_dir })
  }
  return <><ul className="wn-files">{[...files].map(([key, { name, folder }]) => {
    const category = folder?.split('/').at(-1)
    const target = engine === 'tela' && folder && category !== 'bin' ? 'H3 模型目录/' + folder : folder
    return <li key={key}><div><span>{name}</span><small>{target}</small></div>
      {category && <Button size="sm" onClick={() => act.folder(engine, category)}>打开文件夹</Button>}</li>
  })}</ul>{row.reason_code === 'ffmpeg_missing' && <p>{row.hint}</p>}</>
}
const parts = [['comfyui', 'makeImage', 'ComfyUI', '已连接'], ['comfyui_workflows', 'model', '图片模型', '已就绪'], ['tela', 'makeVideo', '视频组件', '已安装'], ['assets_dir', 'folder', '作品文件夹', '可用']]

function Card({ pc, act, close }) {
  const { doctor, status, settings, checking, error } = pc
  const [freeing, setFreeing] = useState(false)
  const gpu = status?.gpu ?? doctor?.gpu
  const queue = status && queueSize(status)
  const comfy = status?.engines.comfyui
  const busy = queue > 0 || comfy?.details.queue_running > 0 || comfy?.details.queue_pending > 0
  const open = () => { close(); act.settings() }
  return <>
    {error && <div className="wn-problem"><Icon name="alert" size={18} /><b>生成核心没启动起来</b><p>{error}</p></div>}
    {gpu && <header className="wn-gpu"><div><b>{gpu.name}</b><Button size="sm" busy={freeing} disabled={!status || !comfy?.available || busy} onClick={async () => {
      setFreeing(true)
      try { await act.release() } finally { setFreeing(false) }
    }}>释放显存</Button></div>
      {gpu.used_mib != null && <Gigabytes used={gpu.used_mib / 1024} total={gpu.total_gb} />}
      {pc.waiting && !status?.paused && <p>{pc.waiting}</p>}
      {blocked(doctor, 'platform_gpu') && <p>{check(doctor, 'platform_gpu').message}</p>}</header>}
    {doctor && <div className="wn-parts">{parts.map(([id, icon, name, done]) => {
      const live = status?.engines[id]
      const row = live?.available === false && !blocked(doctor, id)
        ? { ...live, status: 'blocked', id } : check(doctor, id)
      if (!row) return null
      const sub = id === 'assets_dir' ? settings?.values.assetsDir || settings?.defaultAssetsDir : id === 'comfyui' ? row.status === 'ok' ? '生成图片用的程序' : '请先打开 ComfyUI'
        : id === 'tela' ? 'Tela 和 MiniMax-H3' : pc.options.workflows.filter(flow => flow.kind === 'image' && !flow.own).map(flow => flow.model?.name).filter(Boolean).filter((value, i, all) => all.indexOf(value) === i).join('、')
      const free = row.details?.free_gb
      const word = id === 'assets_dir' && free != null ? '剩 ' + gigabytes(free) : done
      const action = id === 'assets_dir' ? { label: '打开', run: () => act.reveal() } : id === 'comfyui' ? { label: '设置', run: open } : undefined
      return <SettingItem key={id} data-part={id} mark={<Icon name={icon} size={16} />} name={name} sub={sub} status={row.status === 'ok' ? [word, 'ok'] : [id === 'comfyui' ? '未连接' : '需要处理', 'warn']}
        action={action}>
        {row.status !== 'ok' && <Missing row={row} act={act} />}
      </SettingItem>
    })}</div>}
    <footer className="wn-queue">
      {status && <><span>{queue ? '队列里有 ' + queue + ' 个' : '队列是空的'}</span>
        <Button size="sm" onClick={() => act.pause(!status.paused)}>{status.paused ? '继续' : '暂停队列'}</Button></>}
      <Button size="sm" busy={checking} onClick={act.recheck}>{error ? '重新启动' : '重新检查'}</Button>
      {settings && <Small label="引擎设置" icon="sliders" onClick={open} />}
    </footer>
  </>
}

export function Pill({ pc, act }) {
  const [words, tone] = standing(pc)
  return <Popup label="这台电脑" value={words} end sheet="wn-computer" chip="board-chip wn-state" face={<><i data-tone={tone} aria-hidden="true" /><span>{words}</span></>}>{close => <Card {...{ pc, act, close }} />}</Popup>
}

export function Intro({ canvas }) {
  return <div className="wn-start"><section className="wn-prepare wn-problem"><Icon name="alert" size={22} /><h2>只能在 Windows 上用</h2>
    <p>要有 12 GB 以上显存的 NVIDIA 显卡。在 Mac 上可以用画布，在云端生成。</p>
    <Button variant="primary" onClick={canvas}>打开画布</Button>
  </section></div>
}

export function Prepare({ pc, act, canvas }) {
  const { doctor, error, checking } = pc
  const gpu = check(doctor, 'platform_gpu')
  if (!error && (!doctor || ready(doctor))) return <section className="wn-prepare" role="status"><h2>正在启动生成核心</h2></section>
  if (error || gpu?.status === 'blocked') return <section className="wn-prepare wn-problem">
    <Icon name="alert" size={22} /><h2>{error ? '生成核心没启动起来' : '这台电脑用不了本地生成'}</h2>
    <p>{error || gpu?.message}</p>
    {gpu?.status === 'blocked' && <Button variant="primary" onClick={canvas}>打开画布</Button>}
    <Button busy={checking} onClick={act.recheck}>{error ? '重新启动' : '重新检查'}</Button>
    {pc.settings && <Button onClick={act.settings}>引擎设置</Button>}
  </section>
  const rows = [['platform_gpu', '显卡'], ['comfyui', 'ComfyUI'], ['comfyui_workflows', '图片模型']]
  if (blocked(doctor, 'assets_dir')) rows.push(['assets_dir', '作品文件夹'])
  const at = rows.find(([id]) => check(doctor, id)?.status !== 'ok')
  return <section className="wn-prepare"><h2>先把这台电脑准备好</h2>
    <ol>{rows.map(([id, name], index) => {
      const row = check(doctor, id), done = row?.status === 'ok', now = at?.[0] === id
      const sub = id === 'platform_gpu' && doctor.gpu ? doctor.gpu.name + '，' + gigabytes(doctor.gpu.total_gb) + ' 显存'
        : id === 'comfyui' ? done ? '已连接' : '请先打开 ComfyUI' : done ? '已就绪' : row?.message
      return <li key={id} data-now={now || undefined} data-done={done || undefined}>
        <i aria-hidden="true">{done ? <Icon name="check" size={14} /> : index + 1}</i>
        <div><b>{name}</b><small>{sub}</small></div>
        {now && <Button variant="primary" busy={checking} onClick={act.recheck}>重新检查</Button>}
      </li>
    })}</ol>
    {doctor.checks.filter(row => row.status === 'blocked' && row.id !== 'platform_gpu' && row.id !== 'comfyui').map(row => <Missing key={row.id} row={row} act={act} />)}
    <Button variant="ghost" onClick={act.settings}>引擎设置</Button>
  </section>
}
