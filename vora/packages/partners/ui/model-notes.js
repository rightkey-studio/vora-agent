// What a model is for, in Chinese. Engines describe their models in English (Codex in `model/list`, DeepSeek in its
// built-in catalog); a sentence this table knows is shown in Chinese, any other as the engine wrote it. Keyed by the
// sentence, not the model: engines reuse one sentence across generations and add models without notice.
const NOTES = Object.freeze({
  'Our most capable and intuitive model.': '能力最强、最顺手的模型',
  'Previous generation model for complex coding and professional work.': '上一代，适合复杂编码和专业工作',
  'Fast, go-to model for coding and everyday work.': '速度快，编码和日常工作的首选',
  'Efficient model that excels at visual understanding and computer use.': '高效，擅长看图理解和操作电脑',
  'Previous generation model for coding and everyday work.': '上一代，适合编码和日常工作',
  'Legacy model for coding and everyday work.': '旧版，适合编码和日常工作',
  'Fast and affordable model for easier tasks.': '快速实惠，适合简单任务',
  'Legacy fast model for simpler tasks.': '旧版快速模型，适合简单任务',
  'Stronger agentic coding, knowledge, and difficult reasoning; suited to complex or quality-critical tasks at higher cost.': '编码、知识和推理更强，适合复杂或要求高的任务，费用更高',
})

/**
 * @param {string | undefined} description The engine's own sentence about a model.
 * @returns {string} The sentence in Chinese when known, otherwise as given; empty for none.
 */
export function modelNote(description) {
  const text = description?.trim() ?? ''
  return NOTES[text] ?? text
}
