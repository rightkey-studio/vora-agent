/** Keep the content store mounted through navigation to preserve drafts and progress. */
import React, { useRef, useState } from 'react'
import { SocialLibraryView } from '../../packages/app-content/ui/social-client.js'
import { useBand } from './product/Band.jsx'
import { call } from './content/request.mjs'
import 'vora-content:styles'
import './parse.css'

const desktop = (operation, payload) => window.vora.request('desktop/site/' + operation, payload)

/** @returns {React.ReactElement} The Vora materials and downloads pages. */
export function Content({ lang, visible }) {
  const ref = useRef(null)
  const [slot, setSlot] = useState(null)
  useBand(ref)
  return <section ref={ref} className="dshp-content" data-dshp-content="" data-dshp-ui-effect="glass"
    aria-label={lang === 'en' ? 'Content' : '内容运营'}>
    <SocialLibraryView call={call} desktop={desktop} active={visible} floatSlot={slot} />
    <div ref={setSlot} className="content-dock-slot" />
  </section>
}
