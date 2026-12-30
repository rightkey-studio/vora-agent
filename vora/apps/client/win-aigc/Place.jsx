/** Manage engines, model files and storage with the shared settings controls. */
import { useEffect, useState } from 'react'
import { Button, Dialog, Input, Menu, ScrollArea } from '../../../packages/ui/index.jsx'
import { SettingGroup, SettingItem, SettingRow, Switch } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { call } from './api.mjs'
import { check, connected, Gpu, opening, What } from './Computer.jsx'
import { Bar, Handle, Space, Where } from './Install.jsx'
import { bytesOf, gb, installing, modelsOf, notes, pending, pick, progress, space } from './environment.mjs'

const FIELDS = [
  { key: 'comfyuiUrl', label: 'ComfyUI 地址', placeholder: '留空时使用 http://127.0.0.1:8000' },
  { key: 'comfyuiDir', label: 'ComfyUI 安装目录', placeholder: '也可以填共享模型根目录，用来打开模型文件夹' },
  { key: 'telaBin', label: 'Tela 程序', placeholder: '留空时自动查找 tela.exe' },
  { key: 'telaModelsDir', label: 'H3 模型目录', placeholder: '留空时使用系统变量 TELA_MODELS' },
  { key: 'assetsDir', label: '成品目录' },
]


function Fields({ keys, pc, act }) {
  const [patch, set] = useState({}), [busy, wait] = useState(false), [error, fail] = useState(null)
  const values = { ...pc.settings.values, ...patch }
  const save = async () => {
    wait(true)
    try {
      await call('settings/update', { values: patch })
      set({})
      act.notify('设置已保存')
      act.recheck()
    } catch (e) { fail(e) }
    finally { wait(false) }
  }
  return <div className="we-fields">{FIELDS.filter(field => keys.includes(field.key)).map(({ key, label, placeholder }) => {
    const message = error?.details?.field === key && error.message
    return <SettingRow key={key} label={label} error={message}>
      <Input aria-label={label} aria-invalid={Boolean(message)} disabled={busy} value={values[key]}
        placeholder={key === 'assetsDir' ? '默认：' + pc.settings.defaultAssetsDir : placeholder}
        onChange={event => { fail(null); set({ ...patch, [key]: event.target.value }) }} />
    </SettingRow>
  })}
    {error && !error.details?.field && <p role="alert">{error.message}</p>}
    {Object.keys(patch).length > 0 && <div className="we-ways"><Button size="sm" disabled={busy} onClick={() => { set({}); fail(null) }}>取消</Button>
      <Button size="sm" variant="primary" busy={busy} onClick={save}>保存</Button></div>}
  </div>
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

function Task({ task }) {
  const at = progress(task)
  return <><span data-tone={task.error ? 'warn' : undefined}>{at.words}</span>
    {!task.error && task.state !== 'waiting' && <Bar part={at.part} />}</>
}

export function Place({ pc, act, initial }) {
  const { setup } = act, { env, change, busy } = setup
  const [going, remove] = useState(null), [opened, toggle] = useState(initial), [, tick] = useState(0)
  useEffect(() => { const timer = setInterval(() => tick(n => n + 1), 20000); return () => clearInterval(timer) }, [])
  const working = installing(env), tasks = pending(env), locked = working || busy
  const minutes = Math.floor((Date.now() - pc.checkedAt) / 60000)
  const folder = id => change('folder', id ? { id } : {})
  const more = id => <Menu align="end" trigger={<Button size="icon" variant="ghost" aria-label={env.items[id].name + '更多'}><Icon name="more" size={16} /></Button>}
    items={[{ label: '打开文件夹', icon: 'folderOpen', onSelect: () => folder(id) },
      ...env.items[id].owned ? [{ label: '删除', icon: 'trash', danger: true, disabled: locked, onSelect: () => remove(id) }] : []]} />
  const choose = async ids => {
    const plan = await change('plan', { ids })
    if (plan?.ids.length) act.confirm({ ids: plan.ids })
  }
  const actionFor = task => task === tasks[0] ? <Handle setup={setup} /> : undefined
  const statusFor = task => task.error ? ['需要处理', 'warn'] : [task.state === 'paused' ? '已经暂停' : task.state === 'waiting' ? '等待安装' : '正在安装', 'off']
  function program(id, icon) {
    const item = env.items[id], { name, owned, installed } = item
    const image = id === 'comfy', task = tasks.find(task => task.id === id)
    const version = item.installedVersion || pc.status?.engines[image ? 'comfyui' : id]?.version
    const newer = /^\d+\.\d+\.\d+$/u.test(version) && version.localeCompare(item.version, 'en', { numeric: true }) < 0
    const off = image && installed && !connected(pc), starting = image && opening(env)
    const models = modelsOf(env, id).filter(key => !env.items[key].manual)
    const bare = !models.some(key => env.items[key].installed) && !(image ? pc.doctor.capabilities.image : pc.doctor.capabilities.video).available
    const whole = pick({ ...env, ids: [] }, [id], true)
    const probe = check(pc.doctor, image ? 'comfyui_workflows' : 'tela')
    const status = task ? statusFor(task) : !installed ? ['还没安装', 'off'] : starting ? ['正在打开', 'off'] : off ? ['没有打开', 'warn'] :
      bare ? ['还差模型', 'warn'] : probe?.status === 'blocked' ? ['需要处理', 'warn'] : [image ? '已连接' : '已就绪', 'ok']
    const description = !installed ? notes[id] + '，' + gb(bytesOf(env, whole)) : off && !owned ? '请自行打开，再重新检查' :
      [version, owned ? '由 Vora 管理' : '外部安装', newer && '有新版本 ' + item.version].filter(Boolean).join('，')
    const action = task ? actionFor(task) : !installed ? { label: '安装', disabled: locked, run: () => choose(whole) }
      : starting ? undefined : off && owned ? { label: '打开', disabled: busy, run: () => change('launch') }
        : bare ? { label: '下载模型', disabled: locked, run: () => choose([models[0]]) }
          : owned && newer ? { label: '更新', disabled: locked, run: () => act.confirm({ update: id }) } : undefined
    return <SettingItem className="setting-item we-item" mark={<Icon name={icon} size={16} />} name={name}
      help={<What item={item} notify={act.notify} />} sub={task ? <Task task={task} /> : description} status={status} action={action}
      open={opened === id} onOpenChange={open => toggle(open ? id : null)}>
      {installed && item.path && <SettingRow label="位置" hint={item.path}><Button size="sm" onClick={() => folder(id)}>打开文件夹</Button>
        {owned && <Button size="sm" disabled={locked} onClick={() => remove(id)}>删除</Button>}</SettingRow>}
      {image && owned && <SettingRow label="需要时自动打开"><Switch label="需要时自动打开" checked={env.autoStart} disabled={busy}
        onChange={autoStart => change('plan', { autoStart })} /></SettingRow>}
      {env.candidates.filter(c => c.id === id && c.path !== item.path).map(c => <SettingRow key={c.path} label="用已有的" hint={c.path}>
        <Button size="sm" disabled={locked} onClick={() => change('use', { id, path: c.path })}>使用</Button></SettingRow>)}
      <Fields keys={image ? ['comfyuiUrl', 'comfyuiDir'] : ['telaBin', 'telaModelsDir']} {...{ pc, act }} />
      <Missing row={probe} act={act} />
    </SettingItem>
  }
  function model(id) {
    const { installed, name, engine, bytes, manual, license, path, owned } = env.items[id]
    const alone = !env.items[engine].installed, task = tasks.find(task => task.id === id)
    const action = task ? actionFor(task) : installed ? path && more(id) : manual ? { label: '打开文件夹', run: () => folder(id) }
      : { label: alone ? '一起安装' : '下载', disabled: locked, run: () => choose([id]) }
    return <SettingItem key={id} className="setting-item we-item" name={name}
      mark={<Icon name={id === 'upscale' ? 'hd' : engine === 'tela' ? 'makeVideo' : 'image'} size={16} />}
      sub={task ? <Task task={task} /> : manual && !installed ? license : notes[id] + '，' + gb(bytes)}
      status={task ? statusFor(task) : installed ? [owned ? '由 Vora 管理' : path ? '本机已有' : 'ComfyUI 已识别', 'ok'] : manual ? ['手动放置', 'off'] :
        alone ? ['要先装 ' + env.items[engine].name, 'off'] : ['还没下载', 'off']} action={action} />
  }
  const models = Object.keys(env.items).filter(id => env.items[id].engine)
  const used = bytesOf(env, models.filter(id => env.items[id].installed))
  return <ScrollArea className="we-place"><div>
    <header><h2>环境</h2><small>{pc.checking ? '正在检查' : minutes ? minutes + ' 分钟前检查过' : '刚刚检查过'}</small>
      <Button size="sm" busy={pc.checking} onClick={act.recheck}>重新检查</Button>
      {env.error && act.guide && <Button size="sm" onClick={act.guide}>让 Vora 看看</Button>}</header>
    {(setup.error || pc.error || env.error) && <p role="alert">{setup.error || pc.error || env.error} {env.error && '启动日志在 ' + env.log}</p>}
    <SettingGroup title="显卡"><Gpu {...{ pc, act }} /></SettingGroup>
    <SettingGroup title="程序">{program('comfy', 'makeImage')}{program('tela', 'makeVideo')}</SettingGroup>
    <SettingGroup title="模型" action={used > 0 && <small>已用 {gb(used)}</small>}>{models.map(model)}</SettingGroup>
    <SettingGroup title="位置">
      {working ? <Space setup={setup} /> : <SettingRow label="程序和模型" hint={env.directory + '，' + space(env).words}>
        <Button size="sm" onClick={() => folder()}>打开文件夹</Button><Where setup={setup} /></SettingRow>}
      <SettingRow label="作品" hint={pc.settings.values.assetsDir || pc.settings.defaultAssetsDir}>
        <Button size="sm" onClick={() => act.reveal()}>打开文件夹</Button>
        <Button size="sm" onClick={() => toggle(opened === 'assets' ? null : 'assets')}>更改</Button></SettingRow>
      {opened === 'assets' && <Fields keys={['assetsDir']} {...{ pc, act }} />}
    </SettingGroup>
  </div>
  <Dialog open={Boolean(going)} title={going && '删除 ' + env.items[going].name + '？'} onOpenChange={open => { if (!open) remove(null) }}
    footer={<><Button onClick={() => remove(null)}>取消</Button><Button variant="danger" busy={busy} onClick={async () => {
      if (await change('remove', { id: going })) { act.notify('已删除 ' + env.items[going].name); remove(null) }
    }}>删除</Button></>}>
    <p>只删除由 Vora 安装的文件，用到它的工作流要重新安装后才能生成。</p>{setup.error && <p role="alert">{setup.error}</p>}</Dialog>
  </ScrollArea>
}
