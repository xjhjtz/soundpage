$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $PSScriptRoot
$targetRoot = Join-Path $env:LOCALAPPDATA "SoundPageStudio\target"
New-Item -ItemType Directory -Force -Path $targetRoot | Out-Null

$env:CARGO_TARGET_DIR = $targetRoot

Push-Location $repo
try {
  pnpm tauri build @args
}
finally {
  Pop-Location
}
