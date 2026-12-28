/** Test which language the app opens in. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { openingLanguage } from './languages.mjs'

test('A new installation follows the system', () => {
  for (const tag of ['zh', 'zh-CN', 'zh-Hans-CN', 'zh-TW', 'zh-HK']) assert.equal(openingLanguage(null, tag), 'zh', tag)
  for (const tag of ['en-US', 'en-GB', 'ja', 'de-DE', '']) assert.equal(openingLanguage(null, tag), 'en', tag)
})

test('One that was used before stays as it is, whatever the system speaks', () => {
  assert.equal(openingLanguage({ lang: 'zh' }, 'en-US'), 'zh')
  assert.equal(openingLanguage({ lang: 'en' }, 'zh-CN'), 'en')
  assert.equal(openingLanguage({ theme: 'dark' }, 'en-US'), 'zh', 'kept before there was a choice')
})
