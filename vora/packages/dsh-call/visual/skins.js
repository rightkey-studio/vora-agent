import eva from '../assets/sprites/eva/manifest.json' with { type: 'json' }
import evaPainted from '../assets/sprites/eva-painted/manifest.json' with { type: 'json' }
import { validateModelManifest } from './model-manifest.js'

// The looks the assistant can wear. A skin is a directory under assets/sprites whose
// manifest says who it is (id, names, preview, palette, credit) and how it is drawn;
// nothing else in the code names a skin. Adding one is adding its directory and its
// line here; the first is the default.
const MANIFESTS = [eva, evaPainted]

function skin(manifest) {
  validateModelManifest(manifest)
  const base = `sprites/${manifest.id}/`
  return Object.freeze({
    id: manifest.id, name: manifest.name, shortName: manifest.shortName, description: manifest.description, credit: manifest.credit,
    palette: Object.freeze({ ...manifest.palette }), base, manifest: base + 'manifest.json', preview: base + manifest.preview.file,
  })
}

export const SKINS = Object.freeze(MANIFESTS.map(skin))
if (new Set(SKINS.map(entry => entry.id)).size !== SKINS.length) throw new Error('角色配置无效：两个皮肤用了同一个 id')
export const DEFAULT_SKIN_ID = SKINS[0].id
// The manifest a skin's directory served, checked to be that skin's.
export function skinManifest(entry, value) {
  validateModelManifest(value)
  if (value.id !== entry.id) throw new Error('角色配置无效：id。请检查插件资源后重新加载。')
  return value
}
// The skin a stored choice names; an unknown one is the default.
export const skinOf = id => SKINS.find(entry => entry.id === id) || SKINS[0]
