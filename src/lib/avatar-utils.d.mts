export const MAX_AVATAR_FILE_SIZE: number
export const MAX_AVATAR_DATA_URL_LENGTH: number
export function getAvatarFileError(file: Pick<File, 'type' | 'size'> | null | undefined): string | null
export function isAllowedAvatarValue(value: string | null | undefined): boolean
