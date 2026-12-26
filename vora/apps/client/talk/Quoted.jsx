/** The words a message answers, inside the composer over what is being written. */
import React from 'react'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { QuoteIcon } from '../../../packages/partners/ui/icons.js'

/** @param {object} props `label` names the button that takes the quote out. */
export const Quoted = ({ text, label, disabled, onRemove }) => <div className="pt-quote"><QuoteIcon /><span>{text}</span>
  <Tooltip label={label}><Button size="icon" variant="ghost" aria-label={label} disabled={disabled} onClick={onRemove}><Icon name="close" size={14} /></Button></Tooltip></div>
