/** The ways of working of DeepSeek Harness, as the user reads them. One that is not listed keeps the name its engine gives it. */
const MODES = {
  zh: {
    standard: ['标准模式', '能读写文件、搜索、运行命令，适合大多数任务'],
    ptc: ['PTC 模式', '在标准模式上增加批量处理：写程序调用工具，再筛选、去重、统计'],
    minimal: ['极简模式', '只有终端和看图，适合测试和对比模型的基础表现'],
    cordis: ['创造模式', '用对话定制 DeepSeek Harness：编写插件、增加功能、组合出新的工作方式'],
  },
  en: {
    standard: ['Standard', 'Reads and edits files, searches and runs commands. Fits most tasks'],
    ptc: ['PTC', 'Standard plus batch work: writes code that calls tools and sums up'],
    minimal: ['Minimal', 'Only the terminal and pictures, to test and compare a model on its own'],
    cordis: ['Creator', 'Shapes DeepSeek Harness by chatting: plugins, features, new ways of working'],
  },
}
const ORDER = Object.keys(MODES.zh)

/**
 * @param {{ id: string, name?: string, description?: string }[]} rows
 * @param {'zh' | 'en'} lang
 * @returns {object[]} The rows in a steady order, each with the `name` and `description` to show.
 */
export function workModes(rows, lang) {
  const rank = ({ id }) => ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length
  return rows.toSorted((a, b) => rank(a) - rank(b)).map(row => {
    const [name, description] = Object.hasOwn(MODES[lang], row.id) ? MODES[lang][row.id] : [row.name || row.id, row.description]
    return { ...row, name, description }
  })
}
