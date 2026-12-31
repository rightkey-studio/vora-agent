/** The marks of the engines and the light along their edge, for 接引擎 and for the rows of Settings → 模型引擎. */
import React from 'react'
import { AntigravityMark, CodexMark, OpencodeMark, PiMark } from '../../../packages/partners/ui/avatars.js'
import { ModelLogo } from '../../../packages/partners/ui/icons.js'

export const MARKS = { dsh: ModelLogo({ provider: 'deepseek', name: 'DeepSeek' }), chatgpt: <CodexMark />, opencode: <OpencodeMark />, antigravity: <AntigravityMark />, pi: <PiMark /> }

/** `busy` runs along the edge while an engine is looked for or worked on, `done` closes once when it is ready. */
export const Edge = ({ tone }) => <svg className="setup-edge" data-tone={tone} viewBox="0 0 38 38" aria-hidden="true"><rect x="1" y="1" width="36" height="36" rx="11" pathLength="100" /></svg>
