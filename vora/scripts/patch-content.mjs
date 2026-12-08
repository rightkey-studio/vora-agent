import { createHash } from 'node:crypto'
export const hash = (text) => createHash('sha256').update(text).digest('hex')
export function patchedText(source, file, revert = false) {
  const expected = revert ? file.afterSha256 : file.beforeSha256
  const resultHash = revert ? file.beforeSha256 : file.afterSha256
  if (hash(source) === resultHash) return source
  if (hash(source) !== expected) throw new Error(`${file.path}: 内容与已核验版本不一致，拒绝覆盖`)
  let output = source
  for (const edit of revert ? [...file.edits].reverse() : file.edits) {
    const from = revert ? edit.after : edit.before, to = revert ? edit.before : edit.after
    if (output.split(from).length !== 2) throw new Error(`${file.path}: 补丁定位不唯一`)
    output = output.replace(from, to)
  }
  if (hash(output) !== resultHash) throw new Error(`${file.path}: 补丁结果校验失败`)
  return output
}

