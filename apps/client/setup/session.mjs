/** The one 接引擎 of this window: its page begins it, and the chats go on telling of it until a model can answer. */
import { accountText } from 'vora-account:codex'
import { modelSession } from '../account/index.jsx'
import { createSetup } from './store.mjs'

export const engineSetup = createSetup({ request: window.vora.request, account: modelSession, accountText })
