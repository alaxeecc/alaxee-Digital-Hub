import test from 'node:test'
import assert from 'node:assert/strict'
import * as avatar from '../src/lib/avatar-utils.mjs'

const requiredExports = [
  'avatarDataUrlToBlob',
  'createAvatarStorageReference',
  'getAvatarFileError',
  'getAvatarStoragePath',
  'isAllowedAvatarValue',
  'isAvatarStorageReference',
  'MAX_AVATAR_DATA_URL_LENGTH',
  'MAX_AVATAR_FILE_SIZE',
]

test('avatar storage module exports every function imported by App and Settings pages', () => {
  for (const name of requiredExports) assert.ok(name in avatar, `missing export: ${name}`)
})

test('avatar storage reference round-trips a valid owner-scoped object path', () => {
  const path = '123e4567-e89b-12d3-a456-426614174000/123e4567-e89b-12d3-a456-426614174001.webp'
  const reference = avatar.createAvatarStorageReference(path)
  assert.equal(avatar.isAvatarStorageReference(reference), true)
  assert.equal(avatar.getAvatarStoragePath(reference), path)
})

test('invalid avatar storage references are rejected', () => {
  assert.throws(() => avatar.createAvatarStorageReference('../private.webp'))
  assert.equal(avatar.getAvatarStoragePath('not-an-avatar-reference'), null)
})

test('avatar data URL conversion creates a typed Blob', () => {
  const blob = avatar.avatarDataUrlToBlob('data:image/webp;base64,AA==')
  assert.equal(blob.type, 'image/webp')
  assert.equal(blob.size, 1)
})
