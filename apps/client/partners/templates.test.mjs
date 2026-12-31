/** The partner templates: every one is whole, wears its own face and leaves its name to the partner. */
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { GALLERY } from '../../../packages/partners/core/partners/avatar-gallery.js'
import { assertAvatarValue } from '../../../packages/partners/core/partners/avatars.js'
import { FACE_VOICES } from '../../../packages/partners/core/partners/face-voices.js'
import { SPEAKER_LOOKS, SPEAKERS } from '../../../packages/partners/core/engine/spoken.js'
import { LANGUAGES, sampleOf, VOICES } from '../voice/speakers.mjs'
import { GROUPS, TEMPLATES, findTemplates, fromTemplate } from './templates.mjs'

// The form's limits (parts.jsx).
const NAME_MAX = 40
const JOB_MAX = 40
const DUTIES_MAX = 500

const named = rows => rows.map(({ id, name }) => id + ' ' + name).toSorted()

test('templates and gallery faces are the same partners under the same names', () => {
  assert.deepEqual(named(TEMPLATES), named(GALLERY))
})

test('the form takes a whole partner from any template, and the name stays out of its personality', () => {
  for (const template of TEMPLATES) {
    const { name, avatar, jobTitle, description, soul } = fromTemplate(template)
    assert.ok(name && name.length <= NAME_MAX, name)
    assert.ok(jobTitle && jobTitle.length <= JOB_MAX, name)
    assert.ok(description && description.length <= DUTIES_MAX, name)
    assert.equal(assertAvatarValue(avatar), avatar)
    assert.match(soul, /^你是一.+\n\n性格：.+\n说话习惯：.+$/, name)
    // In a personality 「你」 is the partner, so these lines never mean the user by it.
    assert.doesNotMatch(template.personality + template.tone, /你/, name)
    if (name.length > 1) assert.ok(!soul.includes(name), name + ' may be renamed')
    assert.ok(template.greeting && template.strengths.length && template.tasks.length, name)
  }
})

test('every face has a voice, and a man or a woman one of their own sex', () => {
  assert.deepEqual(Object.keys(FACE_VOICES).toSorted(), GALLERY.map(({ id }) => id).toSorted())
  assert.deepEqual(Object.keys(SPEAKER_LOOKS).toSorted(), [...SPEAKERS].toSorted())
  for (const [id, { look, speaker }] of Object.entries(FACE_VOICES)) if (/^[男女]/u.test(look)) assert.equal(SPEAKER_LOOKS[speaker][0], look[0], id)
})

test('each group has partners, and a search narrows within the group', () => {
  assert.deepEqual(findTemplates('', '').map(row => row.id), GROUPS.map(row => row.id))
  assert.equal(findTemplates('', '').flatMap(row => row.templates).length, TEMPLATES.length)
  assert.deepEqual(findTemplates('build', '').map(row => row.id), ['build'])
  assert.deepEqual(findTemplates('', ' 报错  根因 ').flatMap(row => row.templates.map(item => item.id)), ['kai'])
  assert.deepEqual(findTemplates('create', '报错'), [])
})

test('every voice there is can be chosen, and heard in every language first', () => {
  assert.deepEqual(VOICES.map(voice => voice.id).toSorted(), [...SPEAKERS].toSorted())
  for (const { id, name, tags } of VOICES) for (const language of LANGUAGES) {
    for (const lang of ['zh', 'en']) assert.ok(name[lang] && tags[lang][language], id + ' ' + language + ' in ' + lang)
    assert.ok(existsSync(new URL('../voice/samples/' + sampleOf(id, language).split('/').at(-1), import.meta.url)), id + ' ' + language)
  }
})
