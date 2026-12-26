// node sheet.mjs <dev 结果> <held 结果> <recheck 结果>：把用例、标准答案和模型的判断排成一份给人过目的 cases.md。
import { readFileSync, writeFileSync } from 'node:fs'
import { DEV, HELD, MEMBERS, RECHECK } from './cases.mjs'
import { speakers } from './rules.mjs'
const [dev, held, recheck] = process.argv.slice(2).map(path => JSON.parse(readFileSync(path, 'utf8')).rows)
const name = id => MEMBERS.find(member => member.id === id).name
const names = ids => (ids.length === MEMBERS.length ? '谁都行' : ids.map(name).join('、'))
const cell = text => text.replaceAll('|', '\\|')
const chat = lines => lines.map(([who, text]) => `${who}：${text}`).join('<br>')
function wanted({ must = [], any = [], may = [] }) {
  const rest = may.filter(id => !must.includes(id) && !any.flat().includes(id))
  return [must.length && `**${names(must)}**`, ...any.map(group => (group.length === MEMBERS.length ? '**谁都行，至少一位**' : `**${names(group)}里至少一位**`)), !must.length && !any.length && '**不用接**', rest.length && `（${rest.length === MEMBERS.length ? '谁' : names(rest)}接也行）`].filter(Boolean).join('，').replaceAll('，（', '（')
}
function got(item, rows) {
  const mine = rows.filter(row => row.id === item.id && row.round === 0)
  const said = speakers(Object.fromEntries(mine.map(row => [row.me, row.level])), item.history)
  const could = mine.filter(row => row.level === 'could').length
  return said.length ? said.map(id => `${name(id)}：${mine.find(row => row.me === id).reason}`).join('<br>') + (could > 1 ? `<br>（${could} 位都能答，排一位说）` : '') : '没人接'
}
const table = (cases, rows) => ['| # | 群里刚说过 | 你说 | 标准答案 | 模型的判断 |', '|---|---|---|---|---|', ...cases.map(item => `| ${item.id} | ${cell(chat(item.history ?? [])) || '—'} | ${cell(item.say)} | ${wanted(item)} | ${cell(got(item, rows))} |`)].join('\n')
const kinds = [...new Set(DEV.map(item => item.kind))]
writeFileSync(new URL('cases.md', import.meta.url), `# 群聊接话判断：用例与标准答案

测试群：${MEMBERS.map(member => `${member.name}（${member.role}）`).join('、')}。都没有 @ 人。“模型的判断”是 Gemini Helium（思考强度 low）跑一次的结果，其他模型见 [README](README.md)。

${kinds.map(kind => `## ${kind}\n\n${table(DEV.filter(item => item.kind === kind), dev)}`).join('\n\n')}

## 写规则时没看过的 12 句

${table(HELD, held)}

## 发出前再看一眼

| # | 你说 | 别人先说了 | TA 本来想说 | 标准答案 | 模型的判断 |
|---|---|---|---|---|---|
${RECHECK.map(item => { const row = recheck.find(one => one.id === item.id && one.round === 0); return `| ${item.id} | ${cell(item.say)} | ${cell(chat(item.since))} | ${name(item.who)}：${cell(item.draft)} | ${item.keep ? '还是要发' : '收回'} | ${row.level === 'send' ? '发' : '收回'}：${cell(row.reason)} |` }).join('\n')}
`)
