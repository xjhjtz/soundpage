$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $PSScriptRoot
$targetRoot = Join-Path $env:LOCALAPPDATA "SoundPageStudio\target"
New-Item -ItemType Directory -Force -Path $targetRoot | Out-Null

# WebView2 refuses to initialise when the executable lives inside the
# low-integrity Agent workspace on this machine. Keeping Cargo's target
# directory outside the workspace lets `tauri dev` launch normally.
$env:CARGO_TARGET_DIR = $targetRoot

Push-Location $repo
try {
  pnpm tauri dev
}
finally {
  Pop-Location
}
