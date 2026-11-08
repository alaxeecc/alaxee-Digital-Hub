export type PasswordMode = 'login' | 'register' | 'reset-password'

export const MINIMUM_NEW_PASSWORD_LENGTH: number

export function requiresStrongPasswordForMode(mode: PasswordMode): boolean

export function isPasswordLengthAllowed(password: string, mode: PasswordMode): boolean
