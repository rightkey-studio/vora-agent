/** Media the window draws and plays, by file extension. */
export const mediaTypes = new Map(Object.entries({
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.avif': 'image/avif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml',
}))

/** @type {Map<string, 'image' | 'video' | 'audio'>} What an answer shows in place, by extension. */
export const replyMedia = new Map([...mediaTypes].map(([extension, type]) => [extension, type.split('/')[0]]))
