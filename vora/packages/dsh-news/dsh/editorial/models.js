import { current } from '../runtime.js'
export const CAPABILITIES = {
  prefilter: '预筛',
  score: '两次评分',
  understand: '内容理解',
  summarize: '标题摘要',
  structure: '结构化',
  group: '事件归组',
  groupReview: '归组复核',
  digest: '事件综述',
  report: '报告',
  translate: '翻译',
}
export async function modelFor(stage) {
  return current().model.resolve(stage)
}
