// Asking Windows about a path on another computer signs in there with the user's account, so a path somebody else
// wrote may only name one inside a folder the user put there.

import { isAbsolute, relative, resolve, sep } from 'node:path'

/**
 * @param {string} root
 * @param {string} path
 * @returns {boolean} Whether `path` is `root` or lies in it.
 */
export const inside = (root, path) => { const rel = relative(root, path); return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep) }

/**
 * @param {string} path As it was written.
 * @param {string[]} folders The folders the user chose.
 * @returns {boolean} Whether looking at the path would ask another computer the user did not choose.
 */
export const leadsAway = (path, folders) => /^[\\/]{2}/u.test(path) && !folders.some(folder => inside(folder, resolve(path)))
