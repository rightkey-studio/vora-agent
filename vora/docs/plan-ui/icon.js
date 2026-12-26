import * as React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { MapsIcon } from '@hugeicons/core-free-icons'

/** The one picture of plan mode: the + menu, the chip in the composer, the line above it. */
export const PlanIcon = props => React.createElement(HugeiconsIcon, { icon: MapsIcon, size: 16, strokeWidth: 1.5, 'aria-hidden': true, ...props })
