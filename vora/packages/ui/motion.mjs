/** @returns {boolean} Whether the system or the user's own setting asks for no motion. */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced'
