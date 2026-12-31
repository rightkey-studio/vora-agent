/** Classes of a node that is coming or going. */
export const ENTERING = 'node-entering'
export const EXITING = 'node-exiting'
/** @returns {boolean} Whether a node is on the board, not on its way out. */
export const present = node => node.className !== EXITING
