/** Shared window while the engine starts, the first account read settles and a new installation draws its pages ahead. */
import { Loader } from '../../packages/ui/loader.jsx'
import { savedRailWidth } from './rail.mjs'
import './startup.css'

const labels = {
  zh: { loading: '加载中…', check: '正在检查应用文件', engine: '正在启动本地引擎', drawing: '正在准备界面' },
  en: { loading: 'Loading…', check: 'Checking application files', engine: 'Starting the local engine', drawing: 'Preparing the interface' },
}

/**
 * @param {object} props Saved language and rail preference. `stage` says what is being done: `starting` while the engine comes up, on the standalone page only, `drawing` while a new installation draws its pages ahead (setup/Warm.jsx).
 * @returns {React.ReactElement} The window layout without interactive controls or account data.
 */
export function StartupShell({ lang, collapsed, stage }) {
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
          <span id={stage ? undefined : 'vora-stage-title'} aria-hidden="true">{text.loading}</span>
          {stage && <div className="startup-detail" data-stage={stage} role="status">
            {stage === 'drawing' ? text.drawing : <>
              <span className="startup-check">{text.check}</span>
              <span className="startup-engine">{text.engine}</span>
            </>}
          </div>}
        </div>
      </div>
    </main>
  </div>
}
