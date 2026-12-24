/** Keeping the computer awake for phones, and opening the app at sign-in to the computer. */
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { failure } from '../../host/state.mjs'

const run = promisify(execFile)
/** Windows starts the app at sign-in with this argument; macOS tells by itself. */
export const BACKGROUND_ARGUMENT = '--background'

/** @returns {Promise<boolean>} Whether this computer has a battery; false when the system does not say. */
export async function findBattery(platform = process.platform) {
  const options = { timeout: 5000, windowsHide: true }
  try {
    if (platform === 'darwin') return /InternalBattery/u.test((await run('/usr/bin/pmset', ['-g', 'batt'], options)).stdout)
    if (platform !== 'win32') return false
    const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe')
    const { stdout } = await run(powershell, ['-NoProfile', '-NonInteractive', '-Command', '@(Get-CimInstance Win32_Battery).Count'], options)
    return Number(stdout) > 0
  } catch { return false }
}

/**
 * Keeps the system from sleeping by itself; the display may still turn off, and closing the lid still sleeps.
 * @param {object} options
 * @param {Electron.PowerSaveBlocker} options.blocker
 * @param {Electron.PowerMonitor} options.monitor
 * @returns {{ apply(wanted: { onPower: boolean, onBattery: boolean }): void, close(): void }}
 */
export function createKeepAwake({ blocker, monitor }) {
  let wanted = { onPower: false, onBattery: false }
  let held = null
  let battery = monitor.isOnBatteryPower()
  function settle() {
    const keep = battery ? wanted.onBattery : wanted.onPower
    if (keep && held === null) held = blocker.start('prevent-app-suspension')
    else if (!keep && held !== null) {
      blocker.stop(held)
      held = null
    }
  }
  const plugged = () => { battery = false; settle() }
  const unplugged = () => { battery = true; settle() }
  // The cable may have been pulled while the computer slept.
  const woke = () => { battery = monitor.isOnBatteryPower(); settle() }
  monitor.on('on-ac', plugged)
  monitor.on('on-battery', unplugged)
  monitor.on('resume', woke)
  return {
    apply(next) { wanted = next; settle() },
    close() {
      monitor.removeListener('on-ac', plugged)
      monitor.removeListener('on-battery', unplugged)
      monitor.removeListener('resume', woke)
      wanted = { onPower: false, onBattery: false }
      battery = false
      settle()
    },
  }
}

/**
 * The system owns this setting: the user may also turn it off there, and then only there on again.
 * @param {Electron.App} app
 * @returns {{ read(): { enabled: boolean, blocked: boolean }, set(enabled: boolean): void, startedByIt(argv?: string[]): boolean, settings: string }}
 *   `blocked`: asked for, but the system waits for the user to allow it. `settings` is the address of the page to do so.
 */
export function createLoginItem(app, platform = process.platform) {
  const windows = platform === 'win32'
  const options = windows ? { args: [BACKGROUND_ARGUMENT] } : {}
  function read() {
    const { openAtLogin, status, executableWillLaunchAtLogin } = app.getLoginItemSettings(options)
    const blocked = windows ? openAtLogin && !executableWillLaunchAtLogin : status === 'requires-approval'
    return { enabled: openAtLogin || blocked, blocked }
  }
  return {
    read,
    set(enabled) {
      app.setLoginItemSettings({ ...options, openAtLogin: enabled })
      if (read().enabled !== enabled) throw failure('login-item-refused')
    },
    startedByIt: (argv = process.argv) => windows ? argv.includes(BACKGROUND_ARGUMENT) : app.getLoginItemSettings().wasOpenedAtLogin === true,
    settings: windows ? 'ms-settings:startupapps' : 'x-apple.systempreferences:com.apple.LoginItems-Settings.extension',
  }
}
