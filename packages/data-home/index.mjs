/**
 * Where Vora keeps what belongs to the user: partners and their conversations, the sign-in, appearance, connectors and
 * what each App saves. Every package takes the directory from here (README.md lists what lies in it).
 */
import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { PRODUCT_HOME_DIRECTORY } from '../../independent/brand.mjs'

/** Its name inside the product home. */
export const DATA_DIRECTORY = 'data'
/** `~/.vora-agent/data`, unless this process was started with `VORA_DATA_HOME`. */
export const DEFAULT_DATA_HOME = join(homedir(), PRODUCT_HOME_DIRECTORY, DATA_DIRECTORY)
/** Where it was up to 0.1.13; `packages/migration/data-home.mjs` moves it. */
export const FORMER_DATA_HOME = join(homedir(), '.dsh-plugins')

/**
 * @param {string} [override] Absolute directory to use instead; `VORA_DATA_HOME` when the caller names none.
 * @returns {string} The data directory.
 */
export function resolveDataHome(override = process.env.VORA_DATA_HOME) {
  if (override === undefined) return DEFAULT_DATA_HOME
  if (typeof override !== 'string' || !override.trim() || !isAbsolute(override)) throw Error('VORA_DATA_HOME must be an absolute directory')
  return resolve(override)
}

/** The data directory of this process. */
export const DATA_HOME = resolveDataHome()

/**
 * @param {string} path Absolute path as an earlier message gives it.
 * @param {{ former?: string, current?: string }} [homes]
 * @returns {string | null} The same file since the data directory moved, or null for a path that was never in it.
 */
export function movedPath(path, { former = FORMER_DATA_HOME, current = DATA_HOME } = {}) {
  const inside = relative(former, path)
  return former === current || !inside || inside.startsWith('..') || isAbsolute(inside) ? null : join(current, inside)
}
