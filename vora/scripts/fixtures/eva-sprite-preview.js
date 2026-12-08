import { createStage } from '../../packages/dsh-call/visual/renderer.source.js'
import { MODEL_CATALOG, ACTION_IDS, modelPreset } from '../../packages/dsh-call/visual/model-manifest.js'
import { DEFAULT_VIEW } from '../../packages/dsh-call/visual/preferences.js'

const base = '/dsh-call-visual/assets/'
const canvas = document.querySelector('canvas'), status = document.querySelector('#status')
let view = { ...DEFAULT_VIEW, presentation: 'floating' }, stage, loading
try { view.model = modelPreset(localStorage.getItem('eva-style-preview')).id } catch {}
const buttons = (container, entries, select) => entries.forEach(entry => {
  const button = document.createElement('button')
  button.type = 'button'; button.textContent = entry.label; button.dataset.id = entry.id
  button.onclick = () => select(entry.id)
  document.querySelector(container).append(button)
})
function sync() {
  document.querySelectorAll('#models button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.id === view.model)))
  document.querySelectorAll('#actions button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.id === view.action)))
}
async function load(model) {
  loading?.abort(); stage?.dispose(); stage = null
  const abort = new AbortController(); loading = abort
  view = { ...view, model }; sync(); status.textContent = '正在加载…'
  const preset = modelPreset(model)
  try {
    const response = await fetch(base+preset.manifest, { signal: abort.signal })
    if (!response.ok) throw Error('资源读取失败')
    const manifest = await response.json()
    const engine = await createStage({ canvas, manifest, signal: abort.signal,
      assetBase: base+preset.manifest.slice(0,preset.manifest.lastIndexOf('/')+1),
      getSettings: () => view,
      onMetrics: value => { canvas.dataset.frame = String(value.spriteFrame); canvas.dataset.direction = value.direction; canvas.dataset.draws = String(value.renderedFrames) },
      onError: error => { if (!abort.signal.aborted) status.textContent = error.message },
    })
    if (abort.signal.aborted) { engine.dispose(); return }
    stage = engine; canvas.dataset.model = preset.id
    status.textContent = `${preset.label} · ${manifest.layout.frameWidth} × ${manifest.layout.frameHeight} · 已校正肤色`
    try { localStorage.setItem('eva-style-preview', model) } catch {}
  } catch (error) { if (!abort.signal.aborted) status.textContent = error.message }
}
buttons('#models', MODEL_CATALOG, load)
const labels = ['待机','说话','微笑','生气','沮丧','开心','应答','疑问']
buttons('#actions', ACTION_IDS.map((id,i)=>({id,label:labels[i]})), action => {view={...view,action};sync()})
document.querySelector('#motion').onchange = event => { view={...view,motion:event.target.checked} }
document.querySelector('#tracking').onchange = event => { view={...view,tracking:event.target.checked} }
document.querySelector('#theme').onclick = () => document.body.classList.toggle('dark')
document.querySelector('#retry').onclick = () => load(view.model)
window.addEventListener('pagehide', () => { loading?.abort();stage?.dispose() })
load(view.model)
