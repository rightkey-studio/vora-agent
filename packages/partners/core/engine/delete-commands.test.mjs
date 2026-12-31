import assert from 'node:assert/strict'
import test from 'node:test'
import { deletesFiles } from './delete-commands.js'

const check = (expected, commands) => {
  for (const command of commands) assert.equal(deletesFiles(command), expected, JSON.stringify(command))
}

test('the plain ways to delete are seen', () => check(true, [
  'rm a.txt', '/bin/rm -rf dist', '\\rm a', "'rm' a", 'rmdir x', 'unlink a',
  'git clean -fd', 'git -C sub -c a.b=c clean -n', 'git rm a.txt', 'find . -name "*.log" -delete', 'find . -exec rm {} +', "find . -exec sh -c 'rm $1' _ {} \\;",
]))

test('so are those inside a larger command', () => check(true, [
  'npm test && rm a.txt', 'ls; rm a', 'ls\nrm a', 'ls | xargs rm', 'ls | xargs -n 1 -I{} rm {}', 'true || rm a', 'sleep 1 & rm a', '(cd x && rm a)', '{ rm a; }',
  'for f in *; do rm "$f"; done', 'if true; then rm a; fi', '! rm a', 'case x in x) rm a;; esac',
  "sh -c 'rm a'", 'bash -lc "cd x && rm a"', "sudo -u me sh -c 'rm a'", 'FOO=1 rm a', 'env FOO=1 rm a', 'timeout 5 rm a', 'nohup rm a', 'command rm a', 'eval "rm a"',
  'echo $(rm a)', 'echo "$(rm a)"', 'echo `rm a`', 'echo "a $(ls $(rm b))"', 'ls 2>&1; rm a', 'ls &>out; rm a',
  "cat <<'EOF'\nhello\nEOF\nrm a",
  '2>/dev/null rm a', '> log rm a', '&>log rm a', 'FOO=1 2>&1 rm a', 'noglob rm a', 'coproc rm a', 'repeat 2 rm a', '{rm,a}',
]))

test('a command that cannot be read counts as one that deletes', () => check(true, [
  undefined, null, 7, '', '  ', 'echo "a', "echo 'a", 'echo $(ls', 'echo `ls', '$TOOL a', '"$(which rm)" a', 'git $SUB a', 'bash', "echo 'rm a' | sh", 'curl x | bash -s', 'sh -c "$CMD"', 'sh -c',
  "bash <<'EOF'\nrm a\nEOF", 'cat <<EOF\n$(rm a)\nEOF', "cat <<'EOF'\nno end",
]))

test('ordinary work is not taken for a deletion', () => check(false, [
  'ls -la', 'npm test', 'npm run build 2>&1 | tail -20', 'node --test && echo ok', 'grep -rn "rm -rf" src', "echo 'rm a'", 'git status', 'git diff -- rm', 'git log --oneline | head', 'git commit -m "rm old files"',
  'cat rm', 'mkdir rm', 'npm rm-something', 'find . -name rm', 'find . -type f -exec grep -l x {} +', 'ls | xargs wc -l', 'sh build.sh', 'bash ./scripts/test.sh --all', "bash -c 'npm test'",
  'CI=1 npm test', 'env CI=1 npm test', 'echo $HOME', 'echo "$(git rev-parse HEAD)"', 'ls # rm a', 'cat a > b', 'for f in *; do echo "$f"; done', 'echo a#b',
  '2>/dev/null ls', '> log npm test', 'echo {rm,a}',
  "python3 - <<'EOF'\nprint(\"it's rm\")\nrm = 1\nEOF", 'cat <<EOF\nit is $HOME\nEOF', 'node -e "require(\'fs\').rmSync(\'a\')"',
]))
