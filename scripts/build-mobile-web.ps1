param(
  [string]$ApiBaseUrl = 'http://127.0.0.1:5000/api/v1',
  [string]$OutputRoot
)

$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
if ($OutputRoot) { $OutputRoot = [System.IO.Path]::GetFullPath($OutputRoot) }
$buildTemp = Join-Path $workspace '.cache/flutter-web-temp'
New-Item -ItemType Directory -Path $buildTemp -Force | Out-Null
$env:TEMP = $buildTemp
$env:TMP = $buildTemp
$flutterCommand = Get-Command flutter.bat -ErrorAction SilentlyContinue
$flutterExecutable = if ($flutterCommand) { $flutterCommand.Source } else { 'F:\dev\flutter\bin\flutter.bat' }
if (-not (Test-Path -LiteralPath $flutterExecutable)) {
  throw 'Flutter SDK was not found. Add Flutter bin to PATH.'
}

foreach ($application in @('flutter_ho', 'flutter_khach')) {
  $project = Join-Path $workspace "frontend/mobile-app/$application"
  $staging = Join-Path $workspace ".cache/mobile-web-build/$application"
  $destination = if ($OutputRoot) { Join-Path $OutputRoot $application } else { Join-Path $project 'build/web' }
  $baseHref = if ($application -eq 'flutter_khach') { '/mobile/' } else { '/' }
  Push-Location -LiteralPath $project
  try {
    Write-Host "Building $application with API $ApiBaseUrl"
    & $flutterExecutable build web --no-web-resources-cdn --no-wasm-dry-run --optimization-level=1 "--base-href=$baseHref" "--dart-define=API_BASE_URL=$ApiBaseUrl" "--output=$staging"
    if ($LASTEXITCODE -ne 0) { throw "Flutter build failed for $application" }
    New-Item -ItemType Directory -Path $destination -Force | Out-Null
    Get-ChildItem -LiteralPath $staging |
      Where-Object { $_.Name -notin @('index.html', 'flutter_bootstrap.js') } |
      Copy-Item -Destination $destination -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $staging 'index.html'), (Join-Path $staging 'flutter_bootstrap.js') -Destination $destination -Force
    Write-Host "Updated $destination"
  } finally {
    Pop-Location
  }
}
