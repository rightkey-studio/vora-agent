import React, { createContext, useContext } from 'react'
import { Tooltip } from 'radix-ui'
import { useCollisionPadding } from './safe-area.js'

const h = React.createElement
const timing = { delayDuration: 150, skipDelayDuration: 500, disableHoverableContent: true }
const Grouped = createContext(false)

// What a surface with a look of its own (the immersive scene) gives everything it floats:
// a class and the attributes its tokens hang on, and the element to float in. The scene
// is a modal dialog, which takes focus back from anything floated outside it, so its
// menus live inside it.
export const FloatSurface = createContext(null)
export function useFloatClass(className) {
  const surface = useContext(FloatSurface)
  if (!surface) return { className }
  const { container: _container, ...props } = surface
  return { ...props, className: className + ' ' + surface.className }
}
export const useFloatContainer = () => useContext(FloatSurface)?.container ?? undefined

// One provider per group of controls: moving from one control to the next shows the next tip at once.
export function TipProvider({ children }) {
  return h(Tooltip.Provider, timing, h(Grouped.Provider, { value: true }, children))
}

// What a control without visible text does, shown above it and kept inside the visible
// page. A control outside any group times its tip on its own. `off` keeps the tip away
// while the control shows something of its own (an open menu) without remounting it.
export function Tip({ text, off = false, children }) {
  const collisionPadding = useCollisionPadding(), grouped = useContext(Grouped), surface = useFloatClass('dsh-call-tip'), container = useFloatContainer()
  if (!text) return children
  const tip = h(Tooltip.Root, off ? { open: false } : null,
    h(Tooltip.Trigger, { asChild: true }, children),
    h(Tooltip.Portal, { container }, h(Tooltip.Content, { ...surface, side: 'top', sideOffset: 8, collisionPadding }, text)))
  return grouped ? tip : h(Tooltip.Provider, timing, tip)
}
