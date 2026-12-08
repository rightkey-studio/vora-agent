import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

export const AEC_REVISION = '2cec2f52e26646f93bd2d5498bbabf59cba18da9'
export const AEC_ARCHIVE_SHA256 = '3bc3423e71b7280cf96d87b2e429444ed3fee364b94648ce9875ee95b8f485f8'
export const NATIVE_FILES = ['audio.swift', 'Info.plist', 'echo-cancellation.h', 'echo-cancellation.cc']
export const nativeDirectory = new URL('../native/', import.meta.url)
export async function nativeSourceHash(directory = nativeDirectory) {
  const hash = createHash('sha256').update(AEC_ARCHIVE_SHA256)
  for (const file of NATIVE_FILES) hash.update(await readFile(new URL(file, directory)))
  return hash.digest('hex')
}
