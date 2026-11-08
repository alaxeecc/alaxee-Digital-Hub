export const MINIMUM_NEW_PASSWORD_LENGTH = 10

const STRONG_PASSWORD_MODES = new Set(['register', 'reset-password'])

/**
 * Existing accounts may have been created before the 10-character policy.
 * Apply the strong minimum only when a user chooses or resets a password.
 */
export function requiresStrongPasswordForMode(mode) {
  return STRONG_PASSWORD_MODES.has(mode)
}

/**
 * Login length is intentionally left to Supabase Auth. The login form still
 * requires a non-empty value; it must not reject an existing shorter password.
 */
export function isPasswordLengthAllowed(password, mode) {
  if (typeof password !== 'string') return false
  return !requiresStrongPasswordForMode(mode)
    || password.length >= MINIMUM_NEW_PASSWORD_LENGTH
}
