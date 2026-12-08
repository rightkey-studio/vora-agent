function finite(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : null
}

export function progressValue(actual, target) {
  const amount = finite(actual)
  const goal = finite(target)
  if (amount === null || goal === null || goal === 0) return { ratio: null, percent: null, over: false }
  const percent = Math.round(amount / goal * 100)
  return { ratio: Math.min(1, amount / goal), percent, over: amount > goal }
}

export function nutrientProgress(actual, target) {
  const comparator = target?.comparator || 'target'
  const threshold = finite(comparator === 'range' ? target?.lower : comparator === 'max' ? target?.upper ?? target?.value : target?.value ?? target?.lower ?? target)
  let targetText = threshold === null ? '' : String(threshold)
  if (comparator === 'min' && targetText) targetText = `至少 ${targetText}`
  if (comparator === 'max' && targetText) targetText = `上限 ${targetText}`
  if (comparator === 'range' && targetText) targetText = `${targetText}–${target.upper}`
  const progress = progressValue(actual, threshold)
  const upper = finite(target?.upper)
  return { ...progress, actual: finite(actual), target: threshold, targetText, over: comparator === 'min' ? false : comparator === 'range' ? upper !== null && finite(actual) !== null && Number(actual) > upper : progress.over }
}
