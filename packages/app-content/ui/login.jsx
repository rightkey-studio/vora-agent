/** Signing in: the platform's own page stands in the stage, whole, and everything it asks is asked there. */
import React, { useRef } from 'react'
import { WorkingLamp } from '../../ui/index.jsx'
import { useNativePlace } from '../../ui/native-place.mjs'
import { LoginTerms } from './terms.jsx'

/** The platform's page, drawn by the window over this place. */
function Official({ platform, active, desktop }) {
  const ref = useRef(null)
  useNativePlace(ref, active ? platform : null, bounds => desktop('place', { platform, bounds }))
  return <div ref={ref} className="org-social-site" />
}

/** @param {object} props The page once the platform shows something to do (`shown`), and until then that it is on its way. */
export function SignIn({ platform, name, shown, active, desktop }) {
  if (shown) return <Official platform={platform} active={active} desktop={desktop} />
  return <div className="org-social-opening" role="status"><span>正在打开{name}</span><WorkingLamp /></div>
}

/** Nobody is signed in: sign in, or do without. */
export function SignedOut({ name, text, busy, onLogin, onLinks, onOpen }) {
  return <section className="org-social-whole"><div className="org-social-whole-inner">
    <h2>登录{name}</h2><p>{text}</p>
    <LoginTerms onOpen={onOpen} />
    <div className="org-social-pair">
      <button type="button" className="org-social-button" onClick={onLinks}>贴链接下载</button>
      <button type="button" className="org-social-button org-social-primary" aria-disabled={busy || undefined} onClick={busy ? undefined : onLogin}>登录</button>
    </div></div></section>
}
