// Whether a shell command deletes files, for the engines that let a sandboxed command run without asking. It knows the
// plain ways to write one (rm, rmdir, unlink, `git clean`, `git rm`, `find -delete`), alone or inside a larger command.
// What a script or another program deletes by itself cannot be seen from here. A command it cannot read counts as one
// that deletes, so the user is asked.

const DELETES = new Set(['rm', 'rmdir', 'unlink'])
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish'])
// Programs that run the command named after their own options.
const RUNS_ANOTHER = new Set(['sudo', 'doas', 'env', 'command', 'builtin', 'exec', 'nohup', 'time', 'nice', 'timeout', 'stdbuf', 'xargs', 'parallel', 'busybox', 'caffeinate', 'noglob', 'nocorrect', 'coproc', 'repeat', 'watch'])
// Words of the shell's own that stand before a command.
const KEYWORDS = new Set(['do', 'then', 'else', 'elif', 'if', 'while', 'until', '!', '{', '('])
const GIT_DELETES = new Set(['clean', 'rm'])
// The options of `git` itself that take the next word.
const GIT_VALUES = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env'])
const FIND_RUNS = new Set(['-exec', '-execdir', '-ok', '-okdir'])
const ASSIGNMENT_RE = /^[A-Za-z_]\w*\+?=/
// A redirection may stand before the command; the file it names is in the same word or the next.
const REDIRECT_RE = /^(?:\d*|&)[<>]+[&|]?/

const UNREADABLE = Symbol('unreadable')

/**
 * The simple commands of a line, each as its words, with those of every substitution among them; UNREADABLE when a
 * quote, substitution or heredoc does not end. `$` marks a word only the running shell knows.
 */
function commandsOf(text) {
  const commands = []
  let words = []
  let word = null
  let at = 0
  const heredocs = []
  const add = piece => { word = (word ?? '') + piece }
  const endWord = () => {
    if (word === null) return
    words.push(word)
    word = null
  }
  const endCommand = () => {
    endWord()
    if (words.length) commands.push(words)
    words = []
  }
  const inner = source => {
    const found = commandsOf(source)
    if (found === UNREADABLE) return false
    commands.push(...found)
    return true
  }
  // From the character after `$(` to the one that ends it.
  const substitution = () => {
    let depth = 1
    const from = at
    for (; at < text.length; at += 1) {
      const char = text[at]
      if (char === '\\') at += 1
      else if (char === "'" || char === '"') {
        const close = text.indexOf(char, at + 1)
        if (close === -1) return false
        at = close
      } else if (char === '(') depth += 1
      else if (char === ')' && (depth -= 1) === 0) return inner(text.slice(from, at++))
    }
    return false
  }
  const backticks = () => {
    const close = text.indexOf('`', at)
    if (close === -1) return false
    const source = text.slice(at, close)
    at = close + 1
    return inner(source)
  }
  // The dollar sign was read; the name of a variable stays in the word behind its mark.
  const dollar = () => {
    if (text[at] !== '(') { add('$'); return true }
    at += 1
    add('$')
    return substitution()
  }
  // What a heredoc holds is input, not commands, but an unquoted one still runs its substitutions.
  const readHeredocs = () => {
    for (const { mark, quoted, tabs } of heredocs.splice(0)) {
      const from = at
      for (;;) {
        if (at >= text.length) return false
        const next = text.indexOf('\n', at)
        const line = text.slice(at, next === -1 ? text.length : next)
        const start = at
        at = next === -1 ? text.length : next + 1
        if ((tabs ? line.replace(/^\t+/, '') : line) !== mark) continue
        if (!quoted && /\$\(|`/.test(text.slice(from, start))) return false
        break
      }
    }
    return true
  }

  while (at < text.length) {
    const char = text[at]
    at += 1
    if (char === '\\') {
      if (text[at] === '\n') at += 1
      else if (at < text.length) add(text[at++])
    } else if (char === "'") {
      const close = text.indexOf("'", at)
      if (close === -1) return UNREADABLE
      add(text.slice(at, close))
      at = close + 1
    } else if (char === '"') {
      add('')
      for (;;) {
        if (at >= text.length) return UNREADABLE
        const inside = text[at++]
        if (inside === '"') break
        if (inside === '\\') add(text[at++] ?? '')
        else if (inside === '$') { if (!dollar()) return UNREADABLE } else if (inside === '`') { add('$'); if (!backticks()) return UNREADABLE } else add(inside)
      }
    } else if (char === '$') {
      if (!dollar()) return UNREADABLE
    } else if (char === '`') {
      add('$')
      if (!backticks()) return UNREADABLE
    } else if (char === '#' && word === null) {
      const next = text.indexOf('\n', at)
      at = next === -1 ? text.length : next
    } else if (char === '<' && text[at] === '<' && text[at + 1] !== '<') {
      const match = /^<(-?)[ \t]*(?:'([^'\n]+)'|"([^"\n]+)"|\\?([\w.-]+))/.exec(text.slice(at))
      if (!match) return UNREADABLE
      endWord()
      heredocs.push({ tabs: match[1] === '-', mark: match[2] ?? match[3] ?? match[4], quoted: match[4] === undefined || match[0].includes('\\') })
      at += match[0].length
    } else if (char === '\n') {
      endCommand()
      if (heredocs.length && !readHeredocs()) return UNREADABLE
    } else if (char === '&' && (text[at] === '>' || text[at - 2] === '>' || text[at - 2] === '<')) add(char) // `&>` and `2>&1` redirect.
    else if (';|&()'.includes(char)) endCommand()
    else if (/\s/.test(char)) endWord()
    else add(char)
  }
  endCommand()
  return heredocs.length ? UNREADABLE : commands
}

const nameOf = word => word.slice(word.lastIndexOf('/') + 1)

function commandDeletes(words) {
  const rest = [...words]
  for (;;) {
    const redirect = REDIRECT_RE.exec(rest[0] ?? '')
    if (redirect) rest.splice(0, redirect[0] === rest[0] ? 2 : 1)
    else if (KEYWORDS.has(rest[0]) || ASSIGNMENT_RE.test(rest[0] ?? '')) rest.shift()
    else break
  }
  if (!rest.length) return false
  const [program, ...args] = rest
  // Which program it is, only the running shell knows.
  if (program.includes('$') || /\{.*,/.test(program)) return true
  const name = nameOf(program)
  if (DELETES.has(name)) return true
  if (name === 'git') {
    let index = 0
    while (args[index]?.startsWith('-')) index += GIT_VALUES.has(args[index]) ? 2 : 1
    return GIT_DELETES.has(args[index]) || Boolean(args[index]?.includes('$'))
  }
  if (name === 'find') return args.some((arg, index) => arg === '-delete' || FIND_RUNS.has(arg) && commandDeletes(args.slice(index + 1)))
  if (name === 'eval') return deletesFiles(args.join(' '))
  if (SHELLS.has(name)) {
    const flag = args.findIndex(arg => /^-[A-Za-z]*c[A-Za-z]*$/.test(arg))
    if (flag !== -1) return args[flag + 1] === undefined || args[flag + 1].includes('$') || deletesFiles(args[flag + 1])
    // Without a script to run it takes its commands from its input.
    return !args.some(arg => !arg.startsWith('-') && !/^\d*[<>]/.test(arg)) || args.includes('-s')
  }
  // Where its own options end is not known, so every word may be the command it runs.
  if (RUNS_ANOTHER.has(name)) return args.some((arg, index) => !arg.startsWith('-') && !arg.includes('$') && !RUNS_ANOTHER.has(nameOf(arg)) && commandDeletes(args.slice(index)))
  return false
}

/**
 * @param {unknown} command - a shell command line.
 * @returns {boolean} true when it deletes files in a way that can be seen, or cannot be read.
 */
export function deletesFiles(command) {
  if (typeof command !== 'string' || !command.trim()) return true
  const commands = commandsOf(command)
  return commands === UNREADABLE || commands.some(commandDeletes)
}
