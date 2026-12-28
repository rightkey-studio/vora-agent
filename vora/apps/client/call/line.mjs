/**
 * The line a call runs over: MOSS's voice, speaking as the partner. What it cannot answer itself it hands to the partner,
 * whose answer comes back as an event of the Host (docs/voice).
 */
import { PublicRTCCall } from '../../../packages/moss-live/public-rtc.js'
import { readKey } from '../voice/key.mjs'
import { openMicrophone } from '../voice/microphone.mjs'
import { ring } from './ring.mjs'
import { createDial } from './session.mjs'
import { traces } from './trace.mjs'

/** Rings a partner; see createDial. */
export const dial = createDial({
  request: (operation, payload) => window.vora.request(operation, payload),
  subscribe: hear => window.vora.subscribe(hear),
  connect: (grant, options) => PublicRTCCall.connect('vora-ui://app', grant, options),
  createAudio: () => new AudioContext(),
  openMicrophone, hasKey: readKey, ring, trace: traces.begin,
})
