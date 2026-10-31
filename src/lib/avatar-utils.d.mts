export const MAX_AVATAR_FILE_SIZE: number
export const MAX_AVATAR_DATA_URL_LENGTH: number
export function getAvatarFileError(file: Pick<File, 'type' | 'size'> | null | undefined): string | null
export function isAllowedAvatarValue(value: string | null | undefined): boolean

export function avatarDataUrlToBlob(value: string): Blob
export const AVATAR_STORAGE_PREFIX: string
export function isAvatarStorageReference(value: string | null | undefined): boolean
export function createAvatarStorageReference(path: string): string
export function getAvatarStoragePath(value: string | null | undefined): string | null
