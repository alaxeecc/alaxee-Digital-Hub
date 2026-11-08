import test from 'node:test'
import assert from 'node:assert/strict'

import {
  isPasswordLengthAllowed,
  MINIMUM_NEW_PASSWORD_LENGTH,
  requiresStrongPasswordForMode,
} from '../src/lib/auth-password-policy.mjs'

test('existing login passwords are not rejected by a frontend minimum length', () => {
  assert.equal(requiresStrongPasswordForMode('login'), false)
  assert.equal(isPasswordLengthAllowed('123456', 'login'), true)
})

test('registration keeps the 10-character minimum', () => {
  assert.equal(requiresStrongPasswordForMode('register'), true)
  assert.equal(isPasswordLengthAllowed('123456789', 'register'), false)
  assert.equal(isPasswordLengthAllowed('1234567890', 'register'), true)
  assert.equal(MINIMUM_NEW_PASSWORD_LENGTH, 10)
})

test('password reset keeps the 10-character minimum', () => {
  assert.equal(requiresStrongPasswordForMode('reset-password'), true)
  assert.equal(isPasswordLengthAllowed('123456789', 'reset-password'), false)
  assert.equal(isPasswordLengthAllowed('1234567890', 'reset-password'), true)
})
