import * as React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { BodyArmorIcon, ShoulderIcon, BackMuscleBodyIcon, BodyPartMuscleIcon, BodyPartLegIcon, BodyPartSixPackIcon, WorkoutRunIcon } from '@hugeicons/core-free-icons'
const h = React.createElement
const PART_ICONS = { 胸: BodyArmorIcon, 肩: ShoulderIcon, 背: BackMuscleBodyIcon, 臂: BodyPartMuscleIcon, 腿: BodyPartLegIcon, 核心: BodyPartSixPackIcon, 有氧: WorkoutRunIcon }

export function BodyPartIcon({ part, size = 20 }) {
  return PART_ICONS[part] ? h(HugeiconsIcon, { icon: PART_ICONS[part], size, strokeWidth: 1.7, 'aria-hidden': true }) : null
}

export function Icon({ name = 'right' }) {
  const paths = { left: 'm14 6-6 6 6 6', right: 'm10 6 6 6-6 6', down: 'm6 9 6 6 6-6', up: 'm6 15 6-6 6 6', close: 'm6 6 12 12M6 18 18 6', calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z' }
  return h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: paths[name] }))
}

