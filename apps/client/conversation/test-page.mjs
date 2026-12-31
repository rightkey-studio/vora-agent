/** A page of its own for a component under test: `contents` renders into #root, once `setUp` has given the window what the client has. */
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

export async function page(t, contents, setUp = () => {}) {
  const built = await build({
    stdin: { resolveDir: import.meta.dirname, loader: 'jsx', contents: `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { PortalContainer, TooltipProvider } from '../../../packages/partners/ui/controls.js'
      ${contents}` },
    bundle: true, format: 'iife', platform: 'browser', jsx: 'automatic', write: false, outdir: 'out',
    loader: { '.css': 'empty', '.png': 'empty', '.webp': 'empty', '.svg': 'text', '.ttf': 'empty', '.woff2': 'empty' },
  })
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://vora.test/', runScripts: 'outside-only', pretendToBeVisual: true })
  t.after(() => window.close())
  window.ResizeObserver = window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.HTMLElement.prototype.setPointerCapture = () => {}
  window.HTMLElement.prototype.scrollIntoView = () => {}
  window.HTMLElement.prototype.getAnimations = () => []
  window.HTMLCanvasElement.prototype.getContext = () => null
  setUp(window)
  window.eval(built.outputFiles.find(file => file.path.endsWith('.js')).text)
  await delay(60)
  return window
}
