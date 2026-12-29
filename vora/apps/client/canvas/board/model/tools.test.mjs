import assert from 'node:assert/strict'
import { test } from 'node:test'
import { settledParameters, toolOriginal, toolSource, toolSubmission } from './tools.mjs'

const face = { name: 'face_enhancement', kind: 'bool', default: 'true', when: {} }
const tools = [{ tool: 'upscale', available: true, parameters: [{ name: 'style', default: 'general', when: {} }, face, { name: 'face_strength', default: '0.8', when: { face_enhancement: 'true' } }, { name: 'sharpen', default: '', when: {} }] }, { tool: 'convert', available: false, parameters: [] }]
const picture = { id: 'p', type: 'media', data: { asset: { kind: 'upload', id: 'u' }, width: 10, height: 20 } }
const link = { id: 'e', source: 'p', target: 't' }

test('Only settings that apply are sent, and one left to Vora is not', () => {
  assert.deepEqual(settledParameters(tools[0], {}), { style: 'general', face_enhancement: 'true', face_strength: '0.8' })
  assert.deepEqual(settledParameters(tools[0], { face_enhancement: 'false', face_strength: '0.2', sharpen: '0.5' }), { style: 'general', face_enhancement: 'false', sharpen: '0.5' })
})

test('A tool runs on the picture linked to it, once there is one', () => {
  const node = { id: 't', type: 'upscale', data: {} }
  const why = made => made.refusal.reason
  assert.equal(why(toolSubmission({ node, nodes: [picture, node], edges: [link], tools: null })), 'toolsUnread')
  assert.equal(why(toolSubmission({ node, nodes: [node], edges: [], tools })), 'toolNeedsSource')
  assert.equal(why(toolSubmission({ node, nodes: [{ id: 'p', type: 'generate', data: {} }, node], edges: [link], tools })), 'toolWaits')
  assert.equal(why(toolSubmission({ node: { ...node, type: 'convert' }, nodes: [picture], edges: [link], tools })), 'toolOff')
  assert.equal(why(toolSubmission({ node: { ...node, data: { tasks: [{ status: 'running' }] } }, nodes: [picture], edges: [link], tools })), 'toolBusy')
  assert.equal(why(toolSubmission({ node: { ...node, data: { task_ids: Array(100).fill('x') } }, nodes: [picture], edges: [link], tools })), 'nodeFull')
  assert.deepEqual(toolSubmission({ node, nodes: [picture, node], edges: [link], tools }).request.source, { kind: 'upload', id: 'u' })
})

test('A result is compared with what it was made from, not with what is linked now', () => {
  const linked = toolSource('t', [picture], [link])
  assert.deepEqual(toolOriginal({ source: { kind: 'upload', id: 'old' } }, linked), { kind: 'upload', id: 'old' })
  assert.equal(toolOriginal({ source: { kind: 'generation', id: 'gone' } }, linked), null)
  assert.equal(toolOriginal({ source: null }, linked), null)
})
