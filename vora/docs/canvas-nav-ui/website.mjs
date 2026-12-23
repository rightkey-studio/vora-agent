/**
 * The website's own home, for the mock: its components and styles are read from the sibling checkout while building, so
 * the two cannot drift and none of its source is kept here. Only what reads data or changes pages is answered by the mock.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const site = resolve(import.meta.dirname, '../../../../vora-frontend')
const src = join(site, 'src')
const postcss = createRequire(join(site, 'package.json'))('postcss')

/** The rules the home is drawn with. */
const PARTS = /home-stage|home-strip|home-backdrop|side-rays|project-preview|glow-edge|button-primary|\.generation-spinner|\.dot-tip/
const FRAMES = /^(home-stage|spin|generation|dot-tip)/

/** @returns every custom property the website declares on its root, then the rules named in PARTS. */
function styles() {
  const out = []
  for (const file of ['index.css', 'dots.css']) {
    const root = postcss.parse(readFileSync(join(src, file), 'utf8'))
    root.walkAtRules('theme', rule => { rule.replaceWith(postcss.rule({ selector: ':root', nodes: rule.nodes })) })
    root.walkAtRules('variant', rule => { if (rule.params === 'theme-dark') rule.replaceWith(postcss.rule({ selector: '&[data-theme="dark"]', nodes: rule.nodes })) })
    const keep = node => {
      if (node.type === 'atrule') {
        if (node.name === 'keyframes') return FRAMES.test(node.params)
        if (!['media', 'supports'].includes(node.name) || !node.nodes) return false
        node.nodes.filter(child => !keep(child)).forEach(child => child.remove())
        return node.nodes.length > 0
      }
      if (node.type !== 'rule') return false
      if (/^(:root(\[[^\]]*\])?|\.dl)$/.test(node.selector) && !PARTS.test(node.toString())) {
        node.walkDecls(decl => { if (!decl.prop.startsWith('--')) decl.remove() })
        return true
      }
      return PARTS.test(node.selector) || node.selector === ':root'
    }
    root.nodes.filter(node => !keep(node)).forEach(node => node.remove())
    out.push(root.toString())
  }
  return out.join('\n')
}

const STUBS = {
  route: 'export const hrefFor = () => "#"; export const linkClick = (event, route) => { event.preventDefault(); globalThis.mockSite.open(route) }',
  transition: 'export const stageToCanvas = route => globalThis.mockSite.open(route)',
  lastCanvas: 'export const canvasToOpen = (project, canvases) => canvases[0].id',
  videoGeneration: 'export const isVideoFile = () => false',
  generation: 'export const seedAccess = () => {}',
  remix: 'export const arriveAt = () => {}',
  workspace: 'const all = { repo: { getCanvasPreview: async id => globalThis.mockSite.preview(id) } }; export const useWorkspace = () => all',
  AssetImage: 'export default ({ asset, className }) => <img src={asset.src} alt="" draggable={false} className={className} style={{ display: "block", width: "100%", height: "100%", minHeight: 0, objectFit: "cover" }} />',
  AssetVideo: 'export default () => null',
  VoraLoader: 'export default () => null',
  LangProvider: '',
}

const swap = (text, from, to) => { if (text.split(from).length !== 2) throw Error('The website changed; the mock no longer finds: ' + from); return text.replace(from, () => to) }

/** esbuild plugin: `website:home`, `website:backdrop`, `website:glow`, `website:tips` and `website:css`. */
export const website = {
  name: 'website',
  setup(build) {
    const entry = { home: 'components/home/HomeStage.jsx', backdrop: 'components/home/HomeBackdrop.jsx', glow: 'glow.js', tips: 'dots/useTooltips.js' }
    build.onResolve({ filter: /^website:/ }, ({ path }) => {
      const name = path.slice(8)
      return name === 'css' ? { path: 'website.css', namespace: 'website-css' } : { path: join(src, entry[name]) }
    })
    build.onLoad({ filter: /.*/, namespace: 'website-css' }, () => ({ contents: styles(), loader: 'css' }))
    build.onResolve({ filter: /^\./ }, ({ path, importer }) => {
      if (!importer.startsWith(src)) return null
      const name = path.split('/').at(-1)
      if (name === 'i18n') return { path: 'i18n', namespace: 'website-stub' }
      return Object.hasOwn(STUBS, name) ? { path: name, namespace: 'website-stub' } : null
    })
    build.onLoad({ filter: /.*/, namespace: 'website-stub' }, ({ path }) => ({
      loader: 'jsx', resolveDir: src,
      contents: path === 'i18n' ? `import { dict } from ${JSON.stringify(join(src, 'i18n.js'))}
        const words = dict.zh ?? dict['zh-CN'], all = { locale: 'zh-CN', t: (key, values = {}) => (words[key] ?? key).replace(/\\{(\\w+)\\}/g, (_, name) => values[name] ?? '') }
        export const useLang = () => all` : STUBS[path],
    }))
    // One React for both: the website is on a later major than this app.
    build.onResolve({ filter: /^react(-dom)?(\/.*)?$/ }, ({ path, importer, namespace, kind }) =>
      importer.startsWith(site) || namespace === 'website-stub' ? build.resolve(path, { resolveDir: import.meta.dirname, kind }) : null)
    // The composer below the stage needs to know which project is chosen.
    build.onLoad({ filter: /HomeStage\.jsx$/ }, ({ path }) => {
      let text = readFileSync(path, 'utf8')
      text = swap(text, 'session, onSignIn, children }', 'session, onSignIn, children, initial, onPick }')
      text = swap(text, 'const [selected, setSelected] = useState(null)', "const [selected, setSelected] = useState(initial === 'new' ? NEW_PROJECT : initial ?? null)")
      text = swap(text, '  const isNew = !active\n', "  const isNew = !active\n  useEffect(() => { onPick(active?.id ?? 'new') }, [active?.id])\n")
      return { contents: text, loader: 'jsx' }
    })
    // The website's tooltips serve its own parts only; this app has its own.
    build.onLoad({ filter: /useTooltips\.js$/ }, ({ path }) => ({ loader: 'js',
      contents: swap(readFileSync(path, 'utf8'), `const TARGET = 'button, a[href], [role="button"], [role="radio"], [role="tab"], [role="img"][data-hint]'`, "const TARGET = '.home-stage-section [data-hint]'") }))
    // Here the light fills one page of the window, not the whole document.
    build.onLoad({ filter: /HomeBackdrop\.jsx$/ }, ({ path }) => {
      let text = readFileSync(path, 'utf8')
      text = swap(text, 'return createPortal(', 'return (')
      text = swap(text, '</div>, document.body)', '</div>)')
      text = swap(text, '${event.clientX}px', '${event.clientX - el.getBoundingClientRect().x}px')
      text = swap(text, '${event.clientY}px', '${event.clientY - el.getBoundingClientRect().y}px')
      return { contents: text, loader: 'jsx' }
    })
  },
}
