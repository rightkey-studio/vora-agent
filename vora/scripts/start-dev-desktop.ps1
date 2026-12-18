<#
.SYNOPSIS
  Launch the Vora Agent Windows desktop dev build from source using Node 24+ and pnpm.
.EXAMPLE
  .\vora\scripts\start-dev-desktop.ps1
  .\vora\scripts\start-dev-desktop.ps1 -RebuildClient
  .\vora\scripts\start-dev-desktop.ps1 -Mock
  .\vora\scripts\start-dev-desktop.ps1 -Build
#>
[CmdletBinding()]
param(
  [switch]$Build,
  [switch]$Mock,
  [switch]$RebuildClient,
  [string]$TelaModels = ""
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$runtimeDeps = Join-Path $env:LOCALAPPDATA "Programs\Vora Agent\resources\runtime\primary-runtime\dependencies"
$bundledNodeBin = Join-Path $runtimeDeps "node\bin"
$bundledNode = Join-Path $bundledNodeBin "node.exe"
$bundledPnpm = Join-Path $runtimeDeps "pnpm\bin\pnpm.cjs"

function Get-NodeMajor([string]$nodeExe) {
  try {
    $ver = (& $nodeExe -p "process.versions.node.split('.')[0]" 2>$null).Trim()
    return [int]$ver
  } catch {
    return 0
  }
}

$nodeExe = $null
$pnpmArgs = $null

if ((Test-Path $bundledNode) -and (Test-Path $bundledPnpm)) {
  $env:PATH = "$bundledNodeBin;$env:PATH"
  $nodeExe = $bundledNode
  $pnpmArgs = @($bundledPnpm)
} else {
  $sysNode = Get-Command node -ErrorAction SilentlyContinue
  $sysPnpm = Get-Command pnpm -ErrorAction SilentlyContinue
  if ($sysNode -and (Get-NodeMajor $sysNode.Source) -ge 24 -and $sysPnpm) {
    $nodeExe = $sysNode.Source
    $pnpmArgs = @()
  } else {
    throw "需要 Node >= 24 与 pnpm。未找到本机 Vora Agent 内置运行时（$bundledNode），且 PATH 中未安装 Node >= 24 + pnpm。"
  }
}

if ($TelaModels) {
  $env:TELA_MODELS = $TelaModels
}

if ($Mock) {
  $env:DSH_WIN_AIGC_ENGINE = "mock"
} else {
  Remove-Item Env:DSH_WIN_AIGC_ENGINE -ErrorAction SilentlyContinue
}

Push-Location $repoRoot
try {
  if ($RebuildClient) {
    Write-Host "[dev-desktop] 编译 @dsh-plugins/dsh-win-aigc 前端产物..."
    $buildScript = @'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { compile } from './vora/scripts/build-clients.mjs'
const c = {
  id: '@dsh-plugins/dsh-win-aigc',
  source: resolve('vora/packages/dsh-win-aigc/dsh/client.source.js'),
  output: resolve('vora/packages/dsh-win-aigc/dsh/client.js'),
}
await writeFile(c.output, await compile(c))
console.log('[dev-desktop] 已编译:', c.output)
'@
    $buildScript | & $nodeExe --input-type=module -
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }

  $target = if ($Build) { "dev:desktop" } else { "start:desktop" }
  Write-Host "[dev-desktop] 启动 $target（Node: $nodeExe）..."
  if ($pnpmArgs.Count -gt 0) {
    & $nodeExe @pnpmArgs $target
  } else {
    & pnpm $target
  }
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
