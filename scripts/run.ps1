$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $PSScriptRoot
$targetRoot = Join-Path $env:LOCALAPPDATA "SoundPageStudio\target"
$appDir = Join-Path $env:LOCALAPPDATA "SoundPageStudio\app"

$candidates = @(
  (Join-Path $targetRoot "release\soundpage.exe"),
  (Join-Path $targetRoot "debug\soundpage.exe"),
  (Join-Path $repo "src-tauri\target\release\soundpage.exe"),
  (Join-Path $repo "src-tauri\target\debug\soundpage.exe")
)

$exe = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $exe) {
  Write-Host "没有找到已构建的 soundpage.exe。" -ForegroundColor Yellow
  Write-Host "先运行 scripts\build.ps1，或运行 scripts\dev.ps1 进行开发。"
  exit 1
}

New-Item -ItemType Directory -Force -Path $appDir | Out-Null
$staged = Join-Path $appDir "soundpage.exe"
Copy-Item $exe $staged -Force

Write-Host "启动 $staged" -ForegroundColor DarkGray
Start-Process -FilePath $staged
