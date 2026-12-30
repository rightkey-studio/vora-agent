/** A live host approval owns the controls. A saved decision only reads the batch it acknowledged. */
import { Button } from '../../../packages/ui/index.jsx'
import { InstallChoices, InstallProgress } from './Install.jsx'
import { gb, installing, selected, useEnvironment } from './environment.mjs'

/** @param {object} props The host's pending card, conversation control ids and rejection handler. */
export function InstallApproval({ card, own, disabled, onAnswer }) {
  const setup = useEnvironment(true)
  const { env, busy, error, change } = setup
  const install = card.action === 'install', moving = card.action === 'move'
  const title = install ? '要装哪些？' : moving ? '换到 ' + card.drive + ' 盘？' : '接着下载？'
  const current = card.id && env?.approval === card.id
  const drive = env?.drives.find(row => row.letter === card.drive)
  const blocked = !current || disabled || busy || (install && (!selected(env).length || env.needsComfyDir || installing(env))) ||
    (moving && (!drive || env.fixedDestination))
  const action = install ? '同意并安装' : moving ? installing(env) ? '换盘并继续' : '换过去' : '继续'
  return <section id={own('approval')} className="pc-card task-approval we-card" aria-label={title}>
    <h3 className="pc-card-title">{title}</h3>
    {current && <fieldset disabled={disabled || busy}>
      {install ? <InstallChoices setup={setup} drivesOnly /> : <p className="pc-card-text">{moving
        ? drive && !env.fixedDestination ? '装到 ' + drive.directory + '，剩 ' + gb(drive.free) : '这个位置不可用，请在环境页检查安装位置。'
        : '装到 ' + env.destination}</p>}
    </fieldset>}
    {env && !current && <p className="pc-card-text">确认已结束</p>}
    {error && <p role="alert">{error}</p>}
    <div className="pc-card-actions">
      <Button id={own('reject')} size="sm" disabled={disabled || busy} onClick={() => onAnswer('reject')}>
        {install ? '先不装' : moving ? '先不换' : '先不下'}</Button>
      {current && <Button id={own('allow')} size="sm" variant="primary" disabled={blocked}
        onClick={() => change('confirm', { id: card.id, revision: env.revision })}>{action}{install && '，' + gb(env.bytes)}</Button>}
    </div>
  </section>
}

function latest(env) {
  const done = env.tasks.findLast(task => task.state === 'done')
  if (!done) return ''
  const { items } = env
  const image = items.krea2_turbo.installed || items.z_image_turbo.installed
  const next = {
    comfy: image ? '可以试着生成图片了。' : '还需要一个图片模型。',
    tela: items.minimax_h3.installed ? '可以试着生成视频了。' : '还差视频模型 MiniMax-H3。',
    minimax_h3: '可以用图片生成视频了。',
    krea2_turbo: '可以用文字生成图片了。',
    z_image_turbo: '可以试着生成带中文的图片了。',
  }
  return items[done.id].name + ' 已装好。' + next[done.id]
}

/** @param {object} props The approved batch and its position in this conversation. */
export function InstallReceipt({ batch, seq }) {
  const setup = useEnvironment(true, batch)
  const { env, error } = setup
  if (!env || env.batch !== batch || !env.tasks.length) {
    return <span className="pc-decision" data-seq={seq}>{error || (env?.batch === batch ? '已取消剩余安装' : '已确认安装')}</span>
  }
  return <section className="pc-card we-card" data-seq={seq} aria-label="安装进度">
    <InstallProgress setup={setup} readOnly />
    <p className="pc-card-text" role="status">{error || latest(env)}</p>
  </section>
}
