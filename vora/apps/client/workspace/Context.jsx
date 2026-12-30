/** The context of the conversation or group beside it, as a tab of the workspace. */
import React from 'react'
import { Context } from '../context/Context.jsx'
import { SharedProvider } from '../context/shared.jsx'
import { useRead } from '../partners/parts.jsx'

/** @param {object} props The conversation's chat and partner, or its group, with the folder it works in. */
export function ConversationContext({ chatId, groupId, face, project, visible, lang, notify }) {
  const { value: names } = useRead(() => groupId ? window.vora.request('partners/list', {}).then(({ partners }) => Object.fromEntries(partners.map(({ id, name }) => [id, name]))) : Promise.resolve(null), groupId)
  return <SharedProvider {...{ lang, notify }}><Context {...{ chatId, groupId, visible }} names={names ?? undefined} partnerId={face?.id} folder={project} /></SharedProvider>
}
