/** The first window reads local preferences without opening a connection to the Host. */
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import '../../packages/design-tokens/index.css'
import './shell.css'
import './window.css'
import { applyPalette, readPalettes } from './appearance/palette.mjs'
import { StartupShell } from './StartupShell.jsx'
import { openingLanguage } from './languages.mjs'
import { rail } from './rail.mjs'

const root = document.documentElement
let saved
try { saved = JSON.parse(localStorage.getItem('vora.shell.v1')) }
catch { saved = null /* Unreadable preferences use the same defaults as the shell. */ }
root.lang = openingLanguage(saved, navigator.language)
const dark = saved?.theme === 'dark' || (saved?.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
root.dataset.theme = dark ? 'dark' : 'light'
root.dataset.motion = saved?.reduced ? 'reduced' : 'system'
applyPalette(root, readPalettes(saved?.palettes)[root.dataset.theme])
const page = createRoot(document.getElementById('root'))
const narrow = matchMedia(rail.narrow)
const draw = () => page.render(<StartupShell lang={root.lang} collapsed={saved?.collapsed === true || narrow.matches} stage="starting" />)
flushSync(draw)
narrow.addEventListener('change', draw)
