import { EngineError } from './interface.js'

// Engines do not all check tool arguments against the declared schema (DSH's
// raw registration does not, KB-164), so partner tools check their own: the
// subset used by the declarations here — object, array, string, integer,
// boolean, enum, required and closed properties.
export function checkArguments(schema, value, path = '参数') {
  const fail = message => { throw new EngineError('invalid-arguments', `${path}${message}`) }
  if (schema.enum && !schema.enum.includes(value)) fail(`只能是 ${schema.enum.join('、')}`)
  switch (schema.type) {
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) fail('必须是对象')
      for (const key of Object.keys(value)) if (!Object.hasOwn(schema.properties, key)) fail(`不接受字段 ${key}`)
      for (const key of schema.required ?? []) if (value[key] === undefined) fail(`缺少字段 ${key}`)
      for (const [key, child] of Object.entries(schema.properties)) if (value[key] !== undefined) checkArguments(child, value[key], `${key} `)
      return
    }
    case 'array': {
      if (!Array.isArray(value)) fail('必须是列表')
      value.forEach((item, index) => checkArguments(schema.items, item, `${path}第 ${index + 1} 项`))
      return
    }
    case 'string': if (typeof value !== 'string') fail('必须是文字'); return
    case 'integer': if (!Number.isSafeInteger(value)) fail('必须是整数'); return
    case 'boolean': if (typeof value !== 'boolean') fail('必须是布尔值'); return
    default: throw new TypeError(`unsupported schema type ${schema.type}`)
  }
}
