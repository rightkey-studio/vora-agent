/** Shared window while the engine starts and the first account read settles. */
import { Loader } from '../../packages/ui/loader.jsx'
import { savedRailWidth } from './rail.mjs'
import './startup.css'

const labels = {
  zh: { loading: '加载中…', check: '正在检查应用文件', engine: '正在启动本地引擎' },
  en: { loading: 'Loading…', check: 'Checking application files', engine: 'Starting the local engine' },
}

/**
 * @param {object} props Saved language and rail preference. Only the standalone page receives engine progress.
 * @returns {React.ReactElement} The window layout without interactive controls or account data.
 */
export function StartupShell({ lang, collapsed, starting = false }) {
  const text = labels[lang]
  return <div className={'app-shell startup-shell' + (collapsed ? ' is-collapsed' : '')} style={{ '--nav-width': savedRailWidth() + 'px' }}>
    <aside className="side-rail" aria-hidden="true">
      <div className="startup-row startup-action"><i /><span /></div>
      {[72, 94, 58, 78].map(width => <div className="startup-row" key={width}><i /><span style={{ width }} /></div>)}
      <div className="startup-row startup-user"><i /><span /></div>
    </aside>
    <main className="app-stage">
      <div className="startup-panel">
        <div className="startup-status">
          <Loader label={text.loading} />
          <span id="vora-stage-title" aria-hidden="true">{text.loading}</span>
          {starting && <div className="startup-detail" role="status">
            <span className="startup-check">{text.check}</span>
            <span className="startup-engine">{text.engine}</span>
          </div>}
        </div>
      </div>
    </main>
  </div>
}
