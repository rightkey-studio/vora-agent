import { requireDSH } from './dsh-runtime.mjs'
import assert from 'node:assert/strict'
import { realpath, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { apply } from '../packages/dsh-home/dsh/index.js'


const { Context } = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/cordis')))
const ctx = new Context(), tools = new Map(), skills = new Map(), routes = new Map()
const registry = entries => ({ register(value) { assert.ok(!entries.has(value.name)); entries.set(value.name, value); return () => entries.delete(value.name) } })
ctx.provide('tools', registry(tools)); ctx.provide('skills', registry(skills))
ctx.provide('webServer', registry(routes)); ctx.provide('pluginSettings', { read: () => ({ value: {} }) })
try {
  const fiber = ctx.inject(['tools'], apply)
  await fiber
  assert.deepEqual([...tools.keys()].sort(), ['home_air_conditioners', 'home_control_device', 'home_devices', 'home_lights', 'home_manage_devices', 'home_set_air_conditioner', 'home_set_light', 'home_setup'])
  assert.equal(skills.size, 1); assert.equal(routes.size, 1)
  const skill = skills.get('mihome-manage')
  assert.equal(skill.resourceBase.kind, 'directory')
  assert.match(await readFile(join(skill.resourceBase.path, 'references/verification.md'), 'utf8'), /恢复/)
  await fiber.dispose()
  assert.equal(tools.size, 0); assert.equal(skills.size, 0); assert.equal(routes.size, 0)
  console.log('home lifecycle passed: real Cordis registers all tools and readable bundled skill resources, then unregisters tools, skill and health route')
} finally { await ctx.fiber.dispose() }
