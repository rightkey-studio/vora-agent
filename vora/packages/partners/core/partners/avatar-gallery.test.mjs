import assert from 'node:assert/strict'
import test from 'node:test'
import { GALLERY, avatarTone, galleryFace, shownFace } from './avatar-gallery.js'

test('a gallery avatar shows its own face', () => {
  for (const face of GALLERY) assert.equal(shownFace(`gallery:${face.id}`), face)
})

test('an avatar whose face left the gallery still shows a face, always the same one', () => {
  assert.equal(galleryFace('rival'), null)
  const face = shownFace('gallery:rival')
  assert.ok(GALLERY.includes(face))
  assert.equal(shownFace('gallery:rival'), face)
  assert.equal(avatarTone({ kind: 'custom', avatar: 'gallery:rival' }), 'gallery')
})
