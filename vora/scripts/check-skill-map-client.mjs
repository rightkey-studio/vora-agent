// Automated verification for the built-in 技能地图 page (`packages/app-skill-map/ui`),
// bundled through the independent client esbuild plugin and `checkSource` guard.
import assert from 'node:assert/strict'
import path from 'node:path'
import { build } from 'esbuild'
import { checkSource } from '../independent/client.mjs'
import { skillMapClientPlugin } from '../apps/client/skill-map/build.mjs'

const root = path.resolve(import.meta.dirname, '..')

const result = await build({
  absWorkingDir: root,
  stdin: {
    contents: "export { createSkillMapApp } from 'vora-skill-map:app'\nexport { createCall } from 'vora-skill-map:model'\nimport 'vora-skill-map:style'\n",
    resolveDir: root,
    loader: 'js',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  write: false,
  outdir: 'out',
  plugins: [skillMapClientPlugin(checkSource)],
})

const jsFile = result.outputFiles.find((file) => file.path.endsWith('.js'))
const cssFile = result.outputFiles.find((file) => file.path.endsWith('.css'))
assert.ok(jsFile, 'expected bundled JS output')
assert.ok(cssFile, 'expected bundled CSS output')

const pageCode = jsFile.text
const pageCss = cssFile.text
assert.match(pageCss, /\.vora-skill-map\s*\{/)
assert.doesNotMatch(pageCss, /--(?:dsw|dsh|sdsh)-/)
assert.doesNotMatch(pageCode, /__ModuleLoader__|assistantApps\b|dsh-skill-map\/dsh/)

console.log('skill-map client checks passed: esbuild bundle, checkSource guard, CSS token contract')
