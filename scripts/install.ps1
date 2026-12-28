param(
  [switch]$NoRestart,
  [string[]]$Projects = @()
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$PluginSrc = Join-Path $RepoRoot "com.orifer.t3streamdeck.sdPlugin"
$DestDir = Join-Path $env:APPDATA "Elgato\StreamDeck\Plugins\com.orifer.t3streamdeck.sdPlugin"
$ProjectsFile = Join-Path $DestDir "projects.json"

# Check t3 CLI availability
if (-not (Get-Command t3 -ErrorAction SilentlyContinue)) {
  Write-Warning "'t3' CLI was not found in PATH. Install T3 Code CLI before using the plugin."
}

# Preserve existing projects.json across reinstalls unless -Projects is explicitly passed
$SavedProjectsJson = $null
if ((Test-Path $ProjectsFile) -and ($Projects.Count -eq 0)) {
  $SavedProjectsJson = Get-Content -Raw -Path $ProjectsFile
}

# Stop Stream Deck cleanly so files aren't locked during copy
$StreamDeckProc = Get-Process -Name "StreamDeck" -ErrorAction SilentlyContinue
$StreamDeckExe = $null
if ($StreamDeckProc -and -not $NoRestart) {
  $StreamDeckExe = $StreamDeckProc[0].Path
  Write-Host "Stopping Elgato Stream Deck..."
  Stop-Process -Name "StreamDeck" -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
}

if (-not (Test-Path $DestDir)) {
  New-Item -ItemType Directory -Force -Path $DestDir | Out-Null
}

Get-ChildItem -Path $PluginSrc | ForEach-Object {
  Copy-Item -Path $_.FullName -Destination $DestDir -Recurse -Force
}

# Copy production runtime dependencies only
$Pkg = Get-Content -Raw -Path (Join-Path $RepoRoot "package.json") | ConvertFrom-Json
$DestNodeModules = Join-Path $DestDir "node_modules"
New-Item -ItemType Directory -Force -Path $DestNodeModules | Out-Null

foreach ($prop in $Pkg.dependencies.PSObject.Properties) {
  $DepName = $prop.Name
  $DepSrc = Join-Path (Join-Path $RepoRoot "node_modules") $DepName
  if (-not (Test-Path $DepSrc)) {
    throw "Missing dependency '$DepName' in node_modules. Run 'npm install' first."
  }
  Copy-Item -Recurse -Force $DepSrc (Join-Path $DestNodeModules $DepName)
}

$Utf8NoBom = New-Object System.Text.UTF8Encoding $false
$NormalizedProjects = @($Projects | ForEach-Object { $_ -split '[;,]' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
if ($NormalizedProjects.Count -gt 0) {
  $Json = @{ projects = $NormalizedProjects } | ConvertTo-Json -Depth 3
  [System.IO.File]::WriteAllText($ProjectsFile, $Json, $Utf8NoBom)
  Write-Host "Wrote $($NormalizedProjects.Count) project(s) to: $ProjectsFile"
} elseif ($null -ne $SavedProjectsJson) {
  [System.IO.File]::WriteAllText($ProjectsFile, $SavedProjectsJson.TrimStart([char]0xFEFF), $Utf8NoBom)
  Write-Host "Preserved existing projects.json"
}

Write-Host "Installed T3 Code Deck plugin to: $DestDir"

if (-not $NoRestart) {
  if (-not $StreamDeckExe) {
    $DefaultExe = "C:\Program Files\Elgato\StreamDeck\StreamDeck.exe"
    if (Test-Path $DefaultExe) { $StreamDeckExe = $DefaultExe }
  }
  if ($StreamDeckExe -and (Test-Path $StreamDeckExe)) {
    Write-Host "Starting Elgato Stream Deck..."
    Start-Process -FilePath $StreamDeckExe
  } else {
    Write-Host "Restart Elgato Stream Deck to load the updated plugin."
  }
} else {
  Write-Host "Skipping Stream Deck restart (-NoRestart)."
}
