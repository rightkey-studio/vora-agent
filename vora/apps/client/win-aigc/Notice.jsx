/** The notice is available before any environment request has completed. */
import { useState } from 'react'
import { licenses, runtimeNotices } from '../../../packages/app-win-aigc/licenses.js'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button, Dialog, Tooltip } from '../../../packages/ui/index.jsx'
import { openLicense } from './api.mjs'

/** @returns The title bar control and its read-only copyright and risk disclosure. */
export function Notice() {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const follow = event => {
    event.preventDefault()
    setError('')
    openLicense(event.currentTarget.href, setError)
  }
  return <>
    <Tooltip label="重要提示（版权与使用风险）">
      <Button className="wn-notice" variant="ghost" size="sm" aria-label="重要提示" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { setError(''); setOpen(true) }}><Icon name="alert" size={16} /><span>重要提示</span></Button>
    </Tooltip>
    <Dialog className="wn-notice-dialog" title="重要提示" open={open} onOpenChange={setOpen}
      headerAction={error && <span role="alert">{error}</span>}>
      <section>
        <h3 tabIndex={-1} data-autofocus="">风险与免责声明</h3>
        <p>部分开放模型缺少安全限制，已有防护也可能失效。模型可能生成色情、暴力或其他有害内容。</p>
        <p>禁止生成或传播违法、色情、涉及未成年人的性内容，以及煽动暴力或侵害他人权益的内容。未经同意，不得合成他人的肖像、声音或私密影像。</p>
        <p>请审核生成结果，发现有害内容请勿传播。发布时请按适用法律和平台规则标明 AI 生成。你须依法对输入、使用和发布行为负责。Vora Agent 不保证生成结果安全或不侵权。本声明不排除或限制 Vora Agent 的法定责任。</p>
      </section>
      <section>
        <h3>版权说明</h3>
        <p>第三方软件、模型和权重的版权归各自权利人所有。使用前请核实素材、模型和自备 LoRA 的授权。发布、商用或再分发前，请逐项核对适用的许可、地域和署名要求，以对应版本的许可原文为准。</p>
        <ul>{Object.values(licenses).map(({ name, license, terms, sources }) => <li key={name}>
          <div><b>{name}</b><a href={terms} aria-label={name + ' 查看许可'} onClick={follow}>查看许可</a>
            <span>来源</span>{Object.entries(sources).map(([label, url]) =>
              <a key={url} href={url} aria-label={name + ' 来源 ' + label} onClick={follow}>{label}</a>)}
          </div>
          <p>{license}</p>
        </li>)}</ul>
      </section>
      <section>
        <h3>其他运行组件</h3>
        <div>{Object.entries(runtimeNotices).map(([label, url]) => <a key={url} href={url} onClick={follow}>{label}</a>)}</div>
      </section>
    </Dialog>
  </>
}
