/** The first-use checklist and a partner confirmation edit the same versioned plan. */
import { useState } from 'react'
import { Button, Dialog, Input, Menu, useToast } from '../../../packages/ui/index.jsx'
import { SettingRow } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { openLicense } from './api.mjs'
import { gb, installing, notes, pick, progress, selected, space } from './environment.mjs'

export function Bar({ part }) {
  return <i className="we-bar" data-wait={part == null || undefined}><b style={part == null ? undefined : { width: part * 100 + '%' }} /></i>
}

export function Box({ setup, ids, name, scope }) {
  const { env, busy, change } = setup
  const available = ids.filter(id => !env.items[id].manual && !env.items[id].installed)
  if (!available.length) return null
  const count = available.filter(id => env.ids.includes(id)).length, all = count === available.length
  return <button type="button" role="checkbox" className="we-box" aria-checked={all ? true : count ? 'mixed' : false} aria-label={name}
    disabled={busy} onClick={() => change('plan', { ids: pick(env, available, !all, scope) })}>
    <i>{all ? <Icon name="check" size={12} /> : count > 0 && <Icon name="minus" size={12} />}</i></button>
}

async function move({ change, env }, directory) {
  const next = await change('plan', { directory })
  if (!next) return false
  if (env.status === 'failed' && env.peak > env.free && next.peak <= next.free) await change('resume')
  return true
}

export function Where({ setup, drivesOnly }) {
  const { env, busy } = setup
  const [path, edit] = useState(null)
  return <><Menu align="end" trigger={<Button size="sm" disabled={busy || env.status === 'running'}>更改</Button>} items={[
    ...env.drives.map(({ directory, free }) => ({ label: directory[0] + ' 盘，剩 ' + gb(free),
      icon: directory === env.directory ? 'check' : 'folder', onSelect: () => move(setup, directory) })),
    ...drivesOnly ? [] : [{ label: '填写文件夹路径', icon: 'folderOpen', onSelect: () => edit(env.directory) }]]} />
    <Dialog open={path !== null} title="安装位置" dirty={!busy && path !== null && path.trim() !== env.directory} onOpenChange={open => { if (!open) edit(null) }}
      footer={<><Button onClick={() => edit(null)}>取消</Button><Button variant="primary" busy={busy} disabled={!path?.trim()} onClick={async () => {
        if (await move(setup, path.trim())) edit(null)
      }}>保存</Button></>}>
      <SettingRow label="文件夹" error={setup.error}><Input aria-label="安装位置" value={path ?? ''} onChange={event => edit(event.target.value)} /></SettingRow>
    </Dialog></>
}

export function Space({ setup, drivesOnly }) {
  const { env, busy } = setup, { words, tight, other } = space(env)
  return <div className="we-where"><span>装到 {env.destination}</span><small data-tone={tight ? 'warn' : undefined}>{words}</small>
    {env.fixedDestination ? <small>沿用已有程序的模型目录</small> : <>
      {other && env.status !== 'running' && <Button size="sm" disabled={busy} onClick={() => move(setup, other.directory)}>换到 {other.directory[0]} 盘</Button>}
      {(!drivesOnly || env.drives.length > 0) && <Where setup={setup} drivesOnly={drivesOnly} />}</>}</div>
}

/** Installation controls apply to the remaining batch, never to completed files. */
export function Handle({ setup }) {
  const { env, busy, change } = setup
  const [cancel, ask] = useState(false)
  const running = env.status === 'running'
  return <span className="we-acts">
    <Button size="sm" disabled={busy} onClick={() => change(running ? 'pause' : 'resume')}>{running ? '暂停' : env.status === 'failed' ? '重试' : '继续'}</Button>
    <Button size="icon" variant="ghost" disabled={busy} aria-label="取消安装" onClick={() => ask(true)}><Icon name="close" size={16} /></Button>
    <Dialog open={cancel} title="取消剩余安装？" onOpenChange={ask}
      footer={<><Button onClick={() => ask(false)}>保留</Button><Button variant="danger" busy={busy} onClick={() => change('cancel')}>取消安装</Button></>}>
      <p>清除未完成的下载，已经装好的内容会保留。</p></Dialog>
  </span>
}

export function InstallProgress({ setup, readOnly = false }) {
  const { env } = setup
  return <><ol className="we-steps">{env.tasks.map(task => {
    const { words, part } = progress(task)
    return <li key={task.id} data-state={task.state}><p><b>{env.items[task.id].name}</b>
      <small data-tone={task.error ? 'warn' : undefined}>{words}</small></p>
      {!['waiting', 'failed', 'done'].includes(task.state) && <Bar part={part} />}</li>
  })}</ol>{!readOnly && installing(env) && <><Space setup={setup} /><Handle setup={setup} /></>}</>
}

export function Terms({ item }) {
  const notify = useToast()
  return <p><b>{item.name}</b>，{item.source.replace(' · ', '，')}。{item.license}
    <Button size="sm" variant="ghost" onClick={() => openLicense(item.terms, notify)}>查看许可</Button></p>
}

/** @param {object} props A row action fixes the available ids. The setup page and partner card offer the full catalog. */
export function InstallChoices({ setup, drivesOnly, ids }) {
  const { env } = setup
  const choices = Object.entries(env.items).filter(([id, item]) => (!ids || ids.includes(id)) && !item.installed && !item.manual)
  return <><ul className="we-choices">{choices.map(([id, item]) =>
    <li key={id} data-model={item.engine && !env.items[item.engine].installed ? item.engine : undefined}>
      <Box setup={setup} ids={[id]} name={item.name} scope={ids} /><b>{item.name}</b>
      <small>{notes[id]}</small><small>{gb(item.bytes)}</small></li>)}</ul>
    <Space setup={setup} drivesOnly={drivesOnly} />
    {env.needsComfyDir && <p role="alert">请先在环境页填写已有 ComfyUI 的安装目录。</p>}
    <div className="we-terms">{selected(env).map(id => <Terms key={id} item={env.items[id]} />)}</div>
  </>
}

export function ConfirmInstall({ setup, update, ids, close }) {
  const { env, change, busy } = setup
  const item = env.items[update]
  const wanted = selected(env)
  const changed = ids && (wanted.some(id => !ids.includes(id)) || ids.every(id => env.items[id].installed))
  const start = async () => {
    if (await change(update ? 'update' : 'start', update ? { id: update } : { revision: env.revision })) close()
  }
  return <Dialog open title={update ? '更新 ' + item.name : '确认安装'} className="we-card" onOpenChange={open => { if (!open && !busy) close() }}
    footer={<><Button disabled={busy} onClick={close}>取消</Button>
      {!changed && <Button variant="primary" busy={busy} disabled={!update && (!wanted.length || env.needsComfyDir)} onClick={start}>
        {update ? '同意并更新，' + gb(item.bytes) : '同意并安装，' + gb(env.bytes)}</Button>}</>}>
    {update ? <><p>装到 {env.directory}</p><Terms item={item} /></> : changed
      ? <p role="alert">安装内容已改变，请关闭后重新选择。</p> : <InstallChoices setup={setup} ids={ids} />}
    {setup.error && <p role="alert">{setup.error}</p>}
  </Dialog>
}
