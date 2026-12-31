/** Navigation geometry shared by the first frame and the interactive rail. */
export const rail = { min: 220, max: 420, initial: 280, narrow: '(max-width: 880px)' }

/** @returns {number} Width of the expanded rail in CSS pixels. */
export function savedRailWidth() {
  const value = Number(localStorage.navWidth) || rail.initial
  return Math.max(rail.min, Math.min(rail.max, value))
}
