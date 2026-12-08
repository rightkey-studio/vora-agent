import React from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft01Icon, FullScreenIcon, MinimizeScreenIcon } from '@hugeicons/core-free-icons'

const shapes = { back: ArrowLeft01Icon, immersive: FullScreenIcon, exit: MinimizeScreenIcon }

export function icon(name, props = {}) {
  return React.createElement(HugeiconsIcon, { icon: shapes[name], size: 20, strokeWidth: 1.7, className: 'eva-icon', 'aria-hidden': true, ...props })
}
