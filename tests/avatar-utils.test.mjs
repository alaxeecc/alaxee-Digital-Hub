import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getAvatarFileError,
  isAllowedAvatarValue,
  MAX_AVATAR_FILE_SIZE,
  MAX_AVATAR_DATA_URL_LENGTH,
} from '../src/lib/avatar-utils.mjs'

test('accepts supported image uploads within the size limit', () => {
  assert.equal(getAvatarFileError({ type: 'image/jpeg', size: 1024 }), null)
  assert.equal(getAvatarFileError({ type: 'image/webp', size: MAX_AVATAR_FILE_SIZE }), null)
})

test('rejects unsupported or invalid file types', () => {
  assert.match(getAvatarFileError({ type: 'application/pdf', size: 1024 }), /仅支持/)
  assert.match(getAvatarFileError({ type: 'image/svg+xml', size: 1024 }), /仅支持/)
  assert.match(getAvatarFileError(null), /请选择图片/)
})

test('rejects empty and oversized avatar uploads', () => {
  assert.match(getAvatarFileError({ type: 'image/png', size: 0 }), /为空/)
  assert.match(getAvatarFileError({ type: 'image/png', size: MAX_AVATAR_FILE_SIZE + 1 }), /8 MB/)
})

test('accepts HTTPS avatar URLs only', () => {
  assert.equal(isAllowedAvatarValue('https://images.example.com/avatar.png'), true)
  assert.equal(isAllowedAvatarValue('http://images.example.com/avatar.png'), false)
  assert.equal(isAllowedAvatarValue('javascript:alert(1)'), false)
  assert.equal(isAllowedAvatarValue('not a URL'), false)
})

test('accepts supported base64 image data and rejects malformed data', () => {
  assert.equal(isAllowedAvatarValue('data:image/webp;base64,QUJDRA=='), true)
  assert.equal(isAllowedAvatarValue('data:image/svg+xml;base64,PHN2Zz4='), false)
  assert.equal(isAllowedAvatarValue('data:image/webp;base64,not base64'), false)
})

test('enforces the compressed avatar payload size limit', () => {
  const oversized = `data:image/webp;base64,${'A'.repeat(MAX_AVATAR_DATA_URL_LENGTH)}`
  assert.equal(isAllowedAvatarValue(oversized), false)
})
