/** The microphone voice input and live calls listen with: which one the user chose on this computer, and opening it. */
const CHOSEN = 'vora.microphone', CLEANING = 'vora.microphone.cleaning'

export const chosenMicrophone = () => localStorage.getItem(CHOSEN) ?? ''
/** @param {string} id Empty for the system's own choice. */
export function chooseMicrophone(id) {
  if (id) localStorage.setItem(CHOSEN, id)
  else localStorage.removeItem(CHOSEN)
}

/** @returns {{ echoCancellation: boolean, noiseSuppression: boolean, autoGainControl: boolean }} What is done to the sound before it is sent; all of it unless turned off. */
export const cleaning = () => ({ echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...JSON.parse(localStorage.getItem(CLEANING) ?? '{}') })
/** @param {object} patch Applies the next time the microphone is opened. */
export const setCleaning = patch => localStorage.setItem(CLEANING, JSON.stringify({ ...cleaning(), ...patch }))

/** @returns {Promise<{ id: string, name: string }[]>} Those with a name: the system names none before the first use is allowed. */
export async function microphones() {
  const devices = await navigator.mediaDevices.enumerateDevices()
  // The browser lists the system's own choice once more, under these two IDs.
  return devices.filter(({ kind, deviceId, label }) => kind === 'audioinput' && label && !['default', 'communications'].includes(deviceId))
    .map(({ deviceId, label }) => ({ id: deviceId, name: label }))
}

const REASONS = { NotAllowedError: 'microphone-denied', NotFoundError: 'microphone-missing' }

/**
 * A chosen microphone that is unplugged gives way to the system's own choice.
 * @returns {Promise<MediaStream>} Rejects with a `code` of reasons.mjs. Whoever opens it stops its tracks.
 */
export async function openMicrophone() {
  const id = chosenMicrophone()
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { ...(id && { deviceId: { ideal: id } }), ...cleaning() } })
  } catch (error) {
    console.warn('microphone not opened:', error.name)
    throw Object.assign(new Error(error.name), { code: REASONS[error.name] ?? 'microphone-failed' })
  }
}
