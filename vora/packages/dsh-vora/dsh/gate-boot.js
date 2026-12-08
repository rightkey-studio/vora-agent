import { GATE_BOOT_ID, GATE_LAYER, GATE_LIVE_FLAG } from './contract.js'
import { BOOT_HTML, STAGE_CSS } from './stage.js'

// Web renders these rows into index.html, so the first frame is already the entry stage: no frame of the shell shows
// before the session is known (KB-262). The live stage replaces this cover when it mounts, at the same geometry. If
// the Client half never loads, the cover stays and says so after a while instead of leaving the user waiting. Neither
// half ever touches `inert`: the shell's own modals save and restore #root.inert and would hand it back as inert.
const HTML = `<div id="${GATE_BOOT_ID}" class="vora-stage" role="presentation">${BOOT_HTML}<p class="vora-stage-stalled">没有加载出来，请重新打开 Vora Agent</p></div>`

const SCRIPT = `(function(){var cover=document.getElementById(${JSON.stringify(GATE_BOOT_ID)});if(cover&&window[${JSON.stringify(GATE_LIVE_FLAG)}])cover.remove()})()`

export function gateBootRows() {
  return [
    { kind: 'style', text: STAGE_CSS.replaceAll('__GATE_LAYER__', String(GATE_LAYER)) },
    { kind: 'html', placement: 'body', html: HTML },
    { kind: 'script', placement: 'body', text: SCRIPT },
  ]
}
