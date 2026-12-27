$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$PluginSrc = Join-Path $RepoRoot "com.orifer.t3streamdeck.sdPlugin"
$DestDir = Join-Path $env:APPDATA "Elgato\StreamDeck\Plugins\com.orifer.t3streamdeck.sdPlugin"

if (Test-Path $DestDir) {
    Remove-Item -Recurse -Force $DestDir
}

Copy-Item -Recurse -Force $PluginSrc $DestDir
Copy-Item -Recurse -Force (Join-Path $RepoRoot "node_modules") (Join-Path $DestDir "node_modules")

Write-Host "Installed T3 Code Deck plugin to: $DestDir"
Write-Host "Restart Elgato Stream Deck (or unplug/replug) to load the plugin."
