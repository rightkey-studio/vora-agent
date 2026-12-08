/* The renderer receives visual state only. Native credentials and commands have no JS bridge. */
window.evaState = {}
;(async () => {
  const bundle = await (await fetch('/character.json')).json()
  const source = new URL(bundle.entry, location.origin + '/')
  const manifest = await (await fetch(source)).json()
  const settings = { ...bundle.view, presentation: 'immersive', x: 0, y: 0, scale: .9 }
  const stage = await EVAImmersiveRenderer.createStage({
    canvas: document.querySelector('canvas'), manifest,
    assetBase: new URL('.', source).href,
    getSettings: () => settings, getVoiceState: () => window.evaState,
    onMetrics: metrics => { window.evaMetrics = metrics },
    onStatus: () => {}, onError: error => { console.error('Eva renderer:', error.message); document.querySelector('#status').textContent = '角色加载失败，请重新连接' },
  })
  document.querySelector('#status').textContent = ''
  window.addEventListener('pagehide', () => stage.dispose(), { once: true })
})().catch(error => { console.error('Eva renderer:', error.message); document.querySelector('#status').textContent = '角色加载失败，请重新连接' })
