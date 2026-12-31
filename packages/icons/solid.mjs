/**
 * Play and pause are solid everywhere (DESIGN.md §6.10): an outlined pause reads as two hollow boxes. The library's free set has outlines only,
 * so play is its own shape filled, and pause two slim bars, the same as in vora-frontend.
 */
import { PlayIcon } from '@hugeicons/core-free-icons'

export const PlaySolid = PlayIcon.map(([tag, shape]) => [tag, { ...shape, fill: 'currentColor' }])
export const PauseSolid = [6.25, 14.25].map((x, key) => ['rect', { x, y: 5, width: 3.5, height: 14, rx: 1.5, fill: 'currentColor', key: String(key) }])
