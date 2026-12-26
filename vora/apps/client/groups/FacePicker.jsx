/** What a group's picture can be made of: a glyph or a few words, and the colour under them. */
import React, { useState } from 'react'
import { ToggleGroup } from 'radix-ui'
import { Input, Segmented, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { HUES, faceWords, iconAvatar, readAvatar, textAvatar } from '../../../packages/partners/core/groups/avatar.js'

/** The glyphs on offer, by what groups are for. */
export const GLYPHS = ['group', 'test', 'bug', 'code', 'paint', 'video', 'music', 'globe', 'book', 'rocket', 'shop', 'data', 'megaphone', 'briefcase', 'idea', 'shield']

/**
 * @param {object} props `avatar` is what the group wears now, an upload included; `onChange` takes the next one at once.
 */
export function FacePicker({ avatar, onChange, t }) {
  const worn = readAvatar(avatar)
  const [kind, setKind] = useState(worn?.kind ?? 'icon')
  const [words, setWords] = useState(worn?.words?.join('') ?? '')
  const [icon, setIcon] = useState(worn?.icon ?? 'group')
  // An upload has no colour; the first is only what the next choice starts from.
  const [last, setLast] = useState(worn?.hue ?? HUES[0])
  const wear = (words, hue) => onChange(faceWords(words).length ? textAvatar(words, hue) : iconAvatar(icon, hue))
  const write = text => { setWords(text); wear(text, last) }
  const colour = hue => {
    setLast(hue)
    if (kind === 'text') wear(words, hue)
    else onChange(iconAvatar(icon, hue))
  }
  return <div className="gc-picker">
    <Segmented label={t.picture} value={kind} onValueChange={setKind} options={[{ value: 'icon', label: t.glyph }, { value: 'text', label: t.words }]} />
    {kind === 'text'
      // While a word is being composed its letters are not the picture yet.
      ? <Input autoFocus aria-label={t.words} placeholder={t.wordsHint} autoComplete="off" spellCheck={false} value={words}
        onChange={event => event.nativeEvent.isComposing ? setWords(event.target.value) : write(faceWords(event.target.value).join(''))}
        onCompositionEnd={event => write(faceWords(event.currentTarget.value).join(''))} />
      : <ToggleGroup.Root type="single" className="gc-glyphs" aria-label={t.glyph} loop value={worn?.icon ?? ''} onValueChange={name => { if (name) { setIcon(name); onChange(iconAvatar(name, last)) } }}>
        {GLYPHS.map(name => <Tooltip key={name} label={t.glyphs[name]}><ToggleGroup.Item value={name} aria-label={t.glyphs[name]}><Icon name={name} size={18} /></ToggleGroup.Item></Tooltip>)}
      </ToggleGroup.Root>}
    <ToggleGroup.Root type="single" className="gc-hues" aria-label={t.colour} loop value={worn ? String(worn.hue) : ''} onValueChange={hue => { if (hue) colour(Number(hue)) }}>
      {HUES.map((hue, index) => <Tooltip key={hue} label={t.colours[index]}><ToggleGroup.Item value={String(hue)} aria-label={t.colours[index]} style={{ '--hue': hue }}><Icon name="check" size={14} /></ToggleGroup.Item></Tooltip>)}
    </ToggleGroup.Root>
  </div>
}
