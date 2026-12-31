#!/bin/zsh
set -eu
umask 077
folder=${0:A:h}
profile="$HOME/Library/Application Support/Vora Agent M5 6f1cf21a81"
codex_home="${CODEX_HOME:-$HOME/.codex}"
if [[ ! -d "$codex_home" ]]; then
  codex_home="$profile/.codex"
fi
mkdir -p "$profile" "$codex_home"
cd "$profile"
exec /usr/bin/env -i HOME="$profile" USER="$USER" LOGNAME="$USER" LANG="${LANG:-zh_CN.UTF-8}" PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin" TMPDIR="${TMPDIR:-/tmp}" CODEX_HOME="$codex_home" DSH_AGENTS_HOME="$profile/.agents" "$folder/mac-arm64/Vora Agent.app/Contents/MacOS/Vora Agent" >/dev/null 2>&1
