/** How a connector looks wherever it is listed: in the settings page and among what a partner may use. */
import React from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'

const VORA = { kind: 'default', avatar: '' }
export const connectorMark = ({ builtin, kind }) => builtin ? <PartnerAvatar partner={VORA} /> : <Icon name={kind === 'local' ? 'terminal' : 'globe'} size={16} />

const states = {
  zh: { on: '已连接', off: '未连接', 'signed-out': '未登录', connecting: '连接中', failed: '连接失败' },
  en: { on: 'Connected', off: 'Disconnected', 'signed-out': 'Signed out', connecting: 'Connecting', failed: 'Failed' },
}
const tones = { on: 'ok', connecting: 'warn', failed: 'error' }
/** @returns {[string, string]} The words and tone of a connector's state, as `SettingItem` takes them. */
export const connectorStatus = (status, lang = 'zh') => [states[lang][status], tones[status] ?? 'off']

export const voraSub = { zh: '画布、文件、角色和案例', en: 'Canvases, files, characters and cases' }
