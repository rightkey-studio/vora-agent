import test from 'node:test'
import assert from 'node:assert/strict'
import { PICKER_WORDS, effortName } from './picker-words.js'

const keys = (value, path = '') => Object.entries(value).flatMap(([key, child]) => typeof child === 'object' ? keys(child, path + key + '.') : [path + key])

test('an effort reads in the language of the app; one an engine brings that is not known here keeps its own name', () => {
  assert.deepEqual(['low', 'medium', 'xhigh'].map(id => [effortName(id, id, 'zh'), effortName(id, id, 'en')]), [['低', 'Low'], ['中', 'Medium'], ['超高', 'Extra high']])
  assert.equal(effortName('turbo', 'Turbo+', 'zh'), 'Turbo+')
  assert.equal(effortName('constructor', undefined, 'en'), 'constructor')
})

test('both languages have the same words', () => assert.deepEqual(keys(PICKER_WORDS.zh), keys(PICKER_WORDS.en)))
