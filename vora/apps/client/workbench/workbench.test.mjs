/** The UI allowlist covers every registered view endpoint, without granting any Agent write tool. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { workbenchOperations, workbenchExamples } from '../../../packages/client-api/workbench.mjs'
import { createWorkbench } from '../../host/workbench/index.mjs'
import { bundle } from './ui-test.mjs'

test('all original workbench page RPCs remain available with closed arguments', async () => {
  const source = readFileSync(new URL('../../../packages/dsh-workbench/dsh/rpc.js', import.meta.url), 'utf8')
  const routes = [...source.matchAll(/case '([^']+)':/gu)].map(([, route]) => 'workbench/' + route)
  assert.deepEqual(Object.keys(workbenchOperations).sort(), routes.sort())
  for (const [name, check] of Object.entries(workbenchOperations)) {
    assert(check(workbenchExamples[name]), name)
    assert(!check({ ...workbenchExamples[name], actor: 'assistant' }))
  }
  assert(!workbenchOperations['workbench/items/set-priority']({ itemId: 'a', expectedVersion: 1, priority: 5 }))
  assert(!workbenchOperations['workbench/cycle/save-draft']({ ...workbenchExamples['workbench/cycle/save-draft'], expectedRevision: -1 }))
  assert(!workbenchOperations['workbench/settings/update']({ expectedVersion: 1, patch: JSON.parse('{"__proto__":{}}') }))
  const request = createWorkbench({ ctx: {} })
  await assert.rejects(request('workbench/organizer_create_item', {}, AbortSignal.abort()), { code: 'unsupported-operation' })
  await assert.rejects(request('workbench/items/get', { itemId: 'a', actor: 'human' }, AbortSignal.abort()), { code: 'invalid-argument' })
  await assert.rejects(request('workbench/shell/get', {}, AbortSignal.abort()), { code: 'cancelled' })
})

test('independent desktop compiles the original Vora page without legacy theme variables', bundle)
