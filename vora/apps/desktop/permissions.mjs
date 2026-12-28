/** What the app's own pages may ask of the browser: to write to the clipboard, and, in the main window, to listen. */
const ORIGIN = 'vora-ui://app'
const own = address => URL.canParse(address ?? '') && new URL(address).protocol === 'vora-ui:' && new URL(address).host === 'app'

/**
 * @param {object} partition The session the app's windows share.
 * @param {{ primary: () => object | undefined, ask: () => Promise<boolean> }} options The main window's page, and what asks the system for the microphone.
 */
export function installPermissions(partition, { primary, ask }) {
  const listens = (owner, address, frame, kinds) => owner != null && owner === primary() && frame && own(address) && kinds.length > 0 && kinds.every(kind => kind === 'audio')
  partition.setPermissionRequestHandler((owner, permission, callback, details) => {
    if (permission !== 'media') return callback(permission === 'clipboard-sanitized-write')
    if (!listens(owner, details.requestingUrl, details.isMainFrame, details.mediaTypes ?? [])) return callback(false)
    ask().then(callback, () => callback(false))
  })
  // Asked before the request too. The system's own answer comes with the request.
  partition.setPermissionCheckHandler((owner, permission, origin, details) => permission === 'media'
    ? listens(owner, origin || ORIGIN, details.isMainFrame, [details.mediaType]) : permission === 'clipboard-sanitized-write')
  partition.setDevicePermissionHandler(() => false)
}
