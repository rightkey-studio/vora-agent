/** Per-user NSIS updates. The helper runs outside the installation directory until the installer exits. */
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { constants, copyFileSync, existsSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { PRODUCT_NAME } from '../../independent/brand.mjs'

/**
 * Only the per-user installation can be replaced by our silent installer.
 * @param {string} appPath Running executable.
 * @param {string} [localAppData] Windows local application data directory.
 * @returns {string | undefined} Manual update reason, if any.
 */
export function windowsInstallBlocker(appPath, localAppData = process.env.LOCALAPPDATA) {
  if (!localAppData) return 'unsupported'
  const installed = join(localAppData, 'Programs', PRODUCT_NAME, PRODUCT_NAME + '.exe')
  try {
    if (relative(realpathSync.native(installed), realpathSync.native(appPath)) !== ''
      || !existsSync(join(dirname(appPath), 'Uninstall ' + PRODUCT_NAME + '.exe'))) return 'unsupported'
  } catch (error) {
    if (error.code === 'ENOENT') return 'unsupported'
    return 'not-writable'
  }
}

/**
 * Wait for the detached helper to open the old process before allowing shutdown.
 * @param {{ appPath: string, filePath: string, sha256: string, errorPath: string, pid?: number }} job
 * @returns {Promise<void>} Rejects if the helper cannot accept the handoff.
 */
export async function startWindowsInstall({ appPath, filePath, sha256, errorPath, pid = process.pid }) {
  rmSync(errorPath, { force: true })
  const helper = join(dirname(filePath), `windows-update-${randomUUID()}.exe`)
  copyFileSync(join(dirname(appPath), 'resources', 'windows-update.exe'), helper, constants.COPYFILE_EXCL)
  const child = spawn(helper, [String(pid), appPath, filePath, sha256, errorPath], {
    detached: true, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], cwd: dirname(errorPath),
  })
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => child.kill(), 15_000)
    child.once('error', reject)
    child.once('close', code => {
      clearTimeout(timeout)
      reject(new Error(`desktop: Windows update helper exited before accepting the install (${code})`))
    })
    child.stdout.once('data', data => {
      if (data[0] !== 1) return child.kill()
      clearTimeout(timeout)
      child.stdout.destroy()
      child.unref()
      resolve()
    })
  })
}

/**
 * Windows update callbacks for the desktop controller.
 * @param {string} appPath Running executable.
 * @param {string} updateDir Directory outside the installed application.
 * @returns {object} Installation eligibility, handoff and last failure.
 */
export function windowsInstallOptions(appPath, updateDir) {
  const errorPath = join(updateDir, 'windows-install-error.txt')
  const installBlocker = () => windowsInstallBlocker(appPath)
  return {
    installBlocker,
    applyInstall: ({ filePath, manifest }) => {
      if (installBlocker()) throw new Error('desktop: cannot replace this Windows installation')
      return startWindowsInstall({ appPath, filePath, sha256: manifest.sha256, errorPath })
    },
    installOutcome: () => existsSync(errorPath) ? { reason: readFileSync(errorPath, 'utf8') } : undefined,
  }
}
