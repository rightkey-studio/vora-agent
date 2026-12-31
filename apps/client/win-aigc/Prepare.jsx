/** First use remains on the checklist until the user chooses to generate. */
import { useState } from 'react'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { check, connected, gpuInfo, opening, What } from './Computer.jsx'
import { Bar, Box, Handle, Space } from './Install.jsx'
import { bytesOf, gb, installing, modelsOf, notes, pending, progress, selected } from './environment.mjs'

function Row({ icon, name, sub, help, box, warn, done, task, setup, kids, children }) {
  const [open, setOpen] = useState(false), at = task && progress(task)
  const first = task && pending(setup.env)[0] === task
  return <li data-done={done || undefined} data-busy={first || undefined} data-warn={Boolean(warn) || undefined}>
    <div className="we-line" data-box={box ? '' : undefined}>
      {box || <i aria-hidden="true"><Icon name={done ? 'check' : warn ? 'alert' : icon} size={16} /></i>}
      <div><b>{name}{help}</b><small data-tone={task?.error ? 'warn' : undefined}>
        {at ? (setup.env.items[task.id].engine ? setup.env.items[task.id].name + '，' : '') + at.words : sub}
      </small>{warn && <small data-tone="warn">{warn}</small>}
        {first && !task.error && <Bar part={at.part} />}</div>
      <span>{first ? <Handle setup={setup} /> : children}{kids && <Button size="icon" variant="ghost"
        aria-label={(open ? '收起' : '展开') + name} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="chevronDown" size={16} /></Button>}</span>
    </div>{open && <ul>{kids}</ul>}</li>
}

function Kid({ id, act, choosing }) {
  const { setup } = act
  const { name, bytes, manual, installed } = setup.env.items[id]
  const task = pending(setup.env).find(task => task.id === id)
  return <li>{choosing && !installed && !manual ? <Box setup={setup} ids={[id]} name={name} /> :
    <i aria-hidden="true">{installed && <Icon name="check" size={14} />}</i>}
    <div><b>{name}</b><small>{task ? progress(task).words : manual && !installed ? '确认权重许可后手动放入' : notes[id]}</small></div>
    <small>{gb(bytes)}</small>
    {manual && !installed && <Button size="sm" onClick={() => setup.change('folder', { id })}>打开文件夹</Button>}
  </li>
}

function titleOf(env, ready, picture, video, off, lacking) {
  const working = installing(env), stuck = env.status === 'failed'
  if (ready) return [picture && video ? '图片和视频都能生成了' : picture ? '可以生成图片了' : '可以生成视频了',
    stuck || env.status === 'paused' ? '其余的停住了，不影响先开始' : working ? '其余的在后台接着装' : '']
  if (working) return stuck ? ['安装停住了'] : env.status === 'paused' ? ['安装已暂停'] : ['正在安装', '可以去做别的，后台会接着装']
  if (opening(env)) return ['正在打开 ComfyUI']
  if (off) return ['ComfyUI 没打开', env.items.comfy.owned ? env.error : '请自行打开已有的 ComfyUI，然后重新检查']
  if (lacking) {
    const image = lacking === 'comfy', kind = image ? '图片' : '视频'
    return ['还差' + kind + '模型', env.items[lacking].name + ' 装好了，下载 ' + env.items[image ? 'krea2_turbo' : 'minimax_h3'].name + ' 就能生成' + kind]
  }
  return ['选好要装的', '勾选后一起安装，只要图片或只要视频都行']
}

export function Prepare({ pc, act }) {
  const { setup, canvas, guide } = act
  const { env, error, busy, change } = setup
  const runtime = env?.runtime
  const problem = pc.failed ? pc.error : !env && error || runtime?.state === 'failed' && runtime.error
  if (problem) return <section className="wn-prepare wn-problem"><Icon name="alert" size={22} />
    <h2>运行环境没准备好</h2><p>{problem}</p><Button variant="primary" busy={pc.checking} onClick={act.recheck}>重试</Button></section>
  if (!env || !pc.doctor) {
    const part = runtime?.bytes ? runtime.done / runtime.bytes : null
    const preparing = runtime && ['checking', 'downloading', 'starting'].includes(runtime.state)
    return <section className="wn-prepare we-prepare" role="status"><header><h2>{preparing ? '第一次打开，先准备一下' : '正在看这台电脑'}</h2>
      <p>{runtime?.state === 'downloading' ? '正在下载运行环境，只有第一次要等' : preparing && '正在启动生成核心'}</p></header>
      <div className="we-first"><Bar part={part} /><small>{part == null ? '检查中' : Math.floor(part * 100) + '%'}</small></div></section>
  }
  const picture = pc.doctor.capabilities.image.available, video = pc.doctor.capabilities.video.available
  const ready = picture || video, working = installing(env), wanted = selected(env)
  const off = env.items.comfy.installed && !connected(pc) && !opening(env)
  const choosing = !working && !ready
  const lacking = ['comfy', 'tela'].find(id => env.items[id].installed && !modelsOf(env, id).some(key => !env.items[key].manual && env.items[key].installed))
  const [title, line] = titleOf(env, ready, picture, video, off, lacking)
  const { gpu, name, advice } = gpuInfo(pc)
  const tasks = pending(env)
  const program = (id, icon) => {
    const item = env.items[id], { installed, owned, name } = item
    const stopped = id === 'comfy' && off
    const version = item.installedVersion || pc.status?.engines[id === 'comfy' ? 'comfyui' : id]?.version
    return <Row icon={icon} name={name} setup={setup} task={tasks.find(task => task.id === id)}
      done={installed && !stopped && !(id === 'comfy' && opening(env))} help={<What item={item} notify={act.notify} />}
      sub={stopped ? '已安装，没有打开' : id === 'comfy' && opening(env) ? '正在打开' : installed ? ['已就绪', version].filter(Boolean).join('，') : notes[id] + '，' + gb(item.bytes)}
      box={choosing && !installed && <Box setup={setup} ids={[id]} name={name} />}>
      {stopped ? owned ? <Button size="sm" busy={busy} onClick={() => change('launch')}>打开</Button> :
        <Button size="sm" busy={pc.checking} onClick={act.recheck}>重新检查</Button>
        : !installed && choosing && (id === 'comfy' || env.candidates.some(c => c.id === id)) &&
          <Button size="sm" variant="ghost" onClick={() => act.place(id)}>用已有的</Button>}
    </Row>
  }
  const models = (engine, name) => {
    const ids = modelsOf(env, engine), mine = ids.filter(id => env.items[id].installed), chosen = ids.filter(id => wanted.includes(id))
    const shown = chosen.length ? chosen : mine, single = ids.length === 1
    const sub = shown.length ? shown.map(id => env.items[id].name).join('、') + '，' + (chosen.length ? gb(bytesOf(env, chosen)) : '已下载')
      : single ? env.items[ids[0]].name + '，' + gb(env.items[ids[0]].bytes) : ids.filter(id => !env.items[id].manual).length + ' 个可选'
    return <Row icon="model" name={name} sub={sub} setup={setup} task={tasks.find(task => ids.includes(task.id))}
      done={mine.some(id => !env.items[id].manual)}
      box={choosing && ids.some(id => !env.items[id].installed && !env.items[id].manual) && <Box setup={setup} ids={ids} name={name} />}
      kids={!single && ids.map(id => <Kid key={id} {...{ id, act, choosing }} />)} />
  }
  const assets = check(pc.doctor, 'assets_dir')
  return <section className="wn-prepare we-prepare">
    <header><h2>{title}</h2><p>{line}</p></header>
    <ol><Row icon="maximizePanel" name="显卡" sub={gpu ? name + '，' + gpu.total_gb + ' GB' : name} done={!advice} warn={advice}>
      {advice && <Button size="sm" variant="ghost" onClick={canvas}>改用画布</Button>}</Row>
      {program('comfy', 'makeImage')}{models('comfy', '图片模型')}{program('tela', 'makeVideo')}{models('tela', '视频模型')}
      {assets?.status === 'blocked' && <Row icon="folder" name="作品文件夹" warn={assets.message}><Button size="sm" onClick={() => act.place()}>更改</Button></Row>}
    </ol>
    {(choosing || working) && <Space setup={setup} />}
    {error && <p role="alert">{error}</p>}
    <div className="we-ways">
      {ready ? <Button variant="primary" onClick={act.make}>开始生成</Button> :
        choosing && <>{env.needsComfyDir ? <Button onClick={() => act.place('comfy')}>填写 ComfyUI 安装目录</Button> :
          <Tooltip label={wanted.length ? undefined : '先勾选要装的'}><Button disabled={!wanted.length || busy} variant={guide ? 'secondary' : 'primary'}
            onClick={() => act.confirm()}>{guide ? '直接安装' : '安装'}{wanted.length > 0 && '，' + gb(env.bytes)}</Button></Tooltip>}
          {guide && <Button variant="primary" onClick={guide}><Icon name="message" size={16} />让 Vora 带我装</Button>}</>}
      {!ready && env.status === 'failed' && guide && <Button variant="ghost" onClick={guide}>让 Vora 看看</Button>}
    </div>
  </section>
}
