import { DEFAULT_SPEAKER } from '../engine/spoken.js'
import { shownFace } from './avatar-gallery.js'

/**
 * What each gallery face looks like, in words for a model that chooses one without seeing it, and the voice that goes with
 * it: a man's for a man, a woman's for a woman, and for an animal the one that suits its template's manner.
 */
export const FACE_VOICES = Object.freeze({
  clara: { look: '女，棕红短卷发、贝雷帽', speaker: 'serena' },
  qingci: { look: '女，黑发、青色旗袍', speaker: 'serena' },
  claire: { look: '女，金色盘发、珍珠耳环', speaker: 'serena' },
  rhea: { look: '女，酒红短发、风衣', speaker: 'vivian' },
  yan: { look: '男，黑色长发、发簪', speaker: 'ryan' },
  sera: { look: '女，黑色短发、深色西装', speaker: 'vivian' },
  pip: { look: '小熊猫，飞行员护目镜', speaker: 'dylan' },
  kai: { look: '男，寸头、冲锋衣、头戴耳机', speaker: 'dylan' },
  vera: { look: '女，黑色短发、西装、耳坠', speaker: 'vivian' },
  nora: { look: '女，粉色短发、牛仔外套', speaker: 'serena' },
  earl: { look: '灰猫，圆框眼镜、高领毛衣', speaker: 'ryan' },
  kira: { look: '女，黑色短发、绿色运动服', speaker: 'vivian' },
  mila: { look: '女，麻花辫、黑框眼镜', speaker: 'serena' },
  julian: { look: '男，卷发、眼镜、针织衫配领带', speaker: 'dylan' },
  theo: { look: '男，胡子、红色毛线帽', speaker: 'ryan' },
  mochi: { look: '柴犬，格子围巾', speaker: 'dylan' },
  chico: { look: '吉娃娃，红色领巾', speaker: 'vivian' },
  watson: { look: '雪纳瑞，西装领结', speaker: 'ryan' },
  sable: { look: '暹罗猫，紫色高领毛衣', speaker: 'vivian' },
  pearl: { look: '布偶猫，粉色蝴蝶结', speaker: 'serena' },
  lulu: { look: '垂耳兔，蓝色贝雷帽', speaker: 'serena' },
})

/** @returns {string} The voice that goes with an avatar; one whose looks are not known, such as an upload, has the default voice. */
export const faceSpeaker = avatar => avatar?.startsWith('gallery:') ? FACE_VOICES[shownFace(avatar).id].speaker : DEFAULT_SPEAKER
