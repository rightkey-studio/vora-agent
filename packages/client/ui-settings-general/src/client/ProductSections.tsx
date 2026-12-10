/**
 * VORA-PATCH(settings-layout): Vora Agent's Appearance and Personalization pages. Like General,
 * each is a column of feature-owned contributions: Appearance stacks preference rows (theme mode,
 * fonts, the product theme); Personalization stacks whole blocks (the assistant, agent presets),
 * which may close the dialog to continue elsewhere.
 */
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import css from './GeneralSection.module.css'

/** Appearance section props: section owner share plus row render share. */
export type AppearanceSectionComponentProps =
  PropsRuntime<'settings.section'> & PropsRenderSlots<'settings.appearance.item'>

/** Personalization section props: section owner share plus block render share. */
export type PersonalizationSectionComponentProps =
  PropsRuntime<'settings.section'> & PropsRenderSlots<'settings.personalization.item'>

/**
 * Render the Appearance rows.
 * @param props - composed slot props.
 * @returns the section element tree.
 */
export function AppearanceSection({ renderSlot }: AppearanceSectionComponentProps) {
  return <div className={css.section}>{renderSlot('settings.appearance.item', {})}</div>
}

/**
 * Render the Personalization blocks.
 * @param props - composed slot props; `close` passes through to every block.
 * @returns the section element tree.
 */
export function PersonalizationSection({ renderSlot, close }: PersonalizationSectionComponentProps) {
  return <div className={css.blocks}>{renderSlot('settings.personalization.item', { close })}</div>
}
