/** What the record of a generation says: what it was made with, and the pictures that came and did not come back. */
import { elapsed } from '../failures.mjs'
import { draftParameters } from '../model/models.mjs'
import { modelLabel } from '../model/params.mjs'
import { activeStatuses, isVideoFile, openFailures } from '../model/tasks.mjs'
import { wordOfValue } from './words.mjs'

const MOST_BLANK = 4

/** Whether a generation makes video. */
export const isFilm = task => Boolean(task.input?.mode) || (task.images ?? []).some(isVideoFile)

/** @returns {{ model: string, chips: string[], prompt: string }} */
export function factsOf(task, settings, { say, minutes }) {
  const params = draftParameters(task.input ?? {})
  const size = String(params.size ?? '')
  const ratio = params.aspect_ratio || (/^\d+\s*:\s*\d+$/u.test(size) ? size : '')
  const resolution = params.resolution || params.image_size || (/^\d+x\d+$/iu.test(size) ? size : '')
  const took = activeStatuses.has(task.status) ? 0 : elapsed(task)
  return {
    model: task.model ? modelLabel(settings, task.model, task.input?.mode ? 'video' : 'image') : '',
    chips: [ratio && ratio !== 'auto' && wordOfValue(say, ratio), resolution && resolution !== 'auto' && wordOfValue(say, resolution), Number(params.seconds) > 0 && say('secondsValue', { count: params.seconds }), params.quality && say('qualityValue', { value: wordOfValue(say, params.quality) }), took > 0 && say('took', { time: minutes(took) })].filter(Boolean),
    prompt: task.input?.prompt ?? '',
  }
}
/** The pictures of a record in order, then those still to be made again. */
export const slidesOf = (task, tasks) => task.status !== 'succeeded' ? [] : [...(task.images ?? []).map(image => ({ key: image.file_id, image })), ...openFailures(task, tasks).map(failure => ({ key: 'slot-' + failure.slot, failure }))]
/** How many pictures a record without any was asked for, as far as they are drawn. */
export function askedOf(task) {
  const params = draftParameters(task.input ?? {})
  return Math.max(1, Math.min(MOST_BLANK, Number(params.n || params.count) || 1))
}
export function madeAt(task) {
  const at = Number(task.created_at)
  return at > 0 ? at > 1e11 ? at : at * 1000 : Date.parse(task.created_at ?? '') || 0
}
