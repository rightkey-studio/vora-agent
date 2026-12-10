import { PartnerError } from './errors.js'

export const PARTNER_NAME_MAX_LENGTH = 40

// Same identity rule on create and rename: NFKC first so full-width letters and
// ideographic spaces fold before trimming, then case-insensitive. Invisible
// code points are dropped so "Vora" followed by a zero-width space is not a new name.
export function partnerNameKey(name) {
  return String(name).normalize('NFKC').replace(/\p{Default_Ignorable_Code_Point}/gu, '').trim().toLowerCase()
}

export function validatePartnerName(name) {
  if (typeof name !== 'string') throw new PartnerError('invalid-name', '伙伴名字必须是文字')
  const displayName = name.trim()
  if (!partnerNameKey(displayName)) throw new PartnerError('invalid-name', '伙伴名字不能为空')
  if ([...displayName].length > PARTNER_NAME_MAX_LENGTH) throw new PartnerError('invalid-name', `伙伴名字不能超过 ${PARTNER_NAME_MAX_LENGTH} 个字`)
  if (/\p{Cc}/u.test(displayName)) throw new PartnerError('invalid-name', '伙伴名字不能包含控制字符')
  return { displayName, nameKey: partnerNameKey(displayName) }
}
