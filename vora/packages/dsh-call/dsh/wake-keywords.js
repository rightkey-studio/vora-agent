import { pinyin } from 'pinyin-pro'
import { dictionary } from 'cmu-pronouncing-dictionary'
import { resolveWakeConfig, WAKE_MATCH_THRESHOLD } from './wake-config.js'

function pronunciations(text) {
  let paths = [[]]
  const greeting = text.match(/^(?:hi\b|嗨)[,，\s]*/i)
  if (greeting) {
    // pinyin-pro defaults 嗨 to hēi; greetings also need hāi and the English Hi.
    paths = [['h', 'āi'], ['h', 'ēi'], ['HH', 'AY1']]
    text = text.slice(greeting[0].length)
  }
  for (const part of text.match(/[\p{Script=Han}]+|[A-Za-z]+(?:['’][A-Za-z]+)*/gu) || []) {
    let variants
    if (/\p{Script=Han}/u.test(part)) variants = [pinyin(part, { type: 'all', toneSandhi: false }).flatMap(item => [item.initial, item.final].filter(Boolean))]
    else {
      const key = part.toLowerCase().replaceAll('’', "'")
      variants = [dictionary[key], dictionary[key + '(2)'], dictionary[key + '(3)']].filter(Boolean).map(value => value.split(' '))
      if (!variants.length) throw new Error(`本地发音词典暂不支持“${part}”，请使用中文读音或常用英文拼写`)
    }
    paths = paths.flatMap(prefix => variants.map(suffix => [...prefix, ...suffix])).slice(0, 16)
  }
  return paths
}

export function compileWakeKeywords(config) {
  return [...new Set(config.phrases.flatMap(phrase => {
    return pronunciations(phrase).map(tokens => `${tokens.join(' ')} #${WAKE_MATCH_THRESHOLD} @${phrase.replaceAll(' ', '_')}`)
  }))].join('\n') + '\n'
}

export function prepareWakeConfig(settings, binding, calibration) {
  let config = resolveWakeConfig(settings, binding)
  try { return { ...config, keywords: compileWakeKeywords(config), ...(calibration ? { calibration } : {}) } }
  catch (error) {
    if (config.source === 'custom') throw error
    config = resolveWakeConfig({ ...settings, inheritPersona: false })
    return { ...config, warning: error.message + '；当前使用默认伊万，可在设置中填写中文读音。', keywords: compileWakeKeywords(config) }
  }
}
