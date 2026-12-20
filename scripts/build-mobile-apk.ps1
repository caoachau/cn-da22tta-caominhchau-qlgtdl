param(
  [string]$ApiBaseUrl = 'http://10.0.2.2:5000/api/v1',
  [ValidateSet('flutter_ho', 'flutter_khach', 'both')][string]$App = 'both',
  [string]$StagingRoot,
  [string]$OutputRoot,
  [ValidateRange(2, 8)][int]$GradleHeapGiB = 3
)

$ErrorActionPreference = 'Stop'
$repository = Split-Path -Parent $PSScriptRoot
$flutter = Get-Command flutter.bat -ErrorAction SilentlyContinue
$flutterExecutable = if ($flutter) { $flutter.Source } else { 'F:\dev\flutter\bin\flutter.bat' }
if (-not (Test-Path -LiteralPath $flutterExecutable)) { throw 'Add Flutter bin to PATH.' }

$pubCache = if ($env:PUB_CACHE) { [IO.Path]::GetFullPath($env:PUB_CACHE) } else { Join-Path $env:LOCALAPPDATA 'Pub\Cache' }
if (-not $StagingRoot) { $StagingRoot = Join-Path ([IO.Path]::GetPathRoot($pubCache)) 'nep-android-build' }
$StagingRoot = [IO.Path]::GetFullPath($StagingRoot)
if ($StagingRoot -notmatch '^[A-Za-z]:\\[A-Za-z0-9_\\-]+$' -or
    [IO.Path]::GetPathRoot($StagingRoot) -ne [IO.Path]::GetPathRoot($pubCache)) {
  throw 'Use an ASCII staging path without spaces, on the same drive as PUB_CACHE.'
}
if (-not $OutputRoot) { $OutputRoot = Join-Path $repository '.cache\android-apk' }
$OutputRoot = [IO.Path]::GetFullPath($OutputRoot)
$staging = Join-Path $StagingRoot ([guid]::NewGuid().ToString('N'))
$apps = if ($App -eq 'both') { @('flutter_ho', 'flutter_khach') } else { @($App) }
$env:PUB_CACHE = $pubCache

foreach ($project in (@('tourism_ui') + $apps)) {
  $source = Join-Path $repository "frontend\mobile-app\$project"
  $target = Join-Path $staging $project
  & robocopy.exe $source $target /E /XJ /R:1 /W:1 /NFL /NDL /NJH /NJS /NP `
    /XD .dart_tool build .gradle .idea /XF local.properties .flutter-plugins-dependencies
  if ($LASTEXITCODE -ge 8) { throw "Cannot stage $project (robocopy $LASTEXITCODE)." }
}

New-Item -ItemType Directory -Path $OutputRoot -Force | Out-Null
foreach ($project in $apps) {
  Push-Location -LiteralPath (Join-Path $staging $project)
  try {
    $propertiesPath = 'android\gradle.properties'
    $gradleProperties = Get-Content -LiteralPath $propertiesPath | Where-Object {
      $_ -notmatch '^(org\.gradle\.jvmargs|org\.gradle\.workers\.max|kotlin\.compiler\.execution\.strategy)='
    }
    $gradleProperties += "org.gradle.jvmargs=-Xmx${GradleHeapGiB}G -XX:MaxMetaspaceSize=1G -Dfile.encoding=UTF-8"
    $gradleProperties += 'org.gradle.workers.max=2'
    $gradleProperties += 'kotlin.compiler.execution.strategy=in-process'
    Set-Content -LiteralPath $propertiesPath -Value $gradleProperties -Encoding ASCII
    $ErrorActionPreference = 'Continue'
    $pubOutput = & $flutterExecutable pub get 2>&1
    $pubExitCode = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    $pubOutput | ForEach-Object { Write-Host $_ }
    if ($pubExitCode -ne 0) {
      $packageConfig = '.dart_tool\package_config.json'
      $pluginConfig = '.flutter-plugins-dependencies'
      $windowsSymlinkMessage = ($pubOutput | Out-String) -match 'requires symlink support'
      if (-not ($windowsSymlinkMessage -and (Test-Path -LiteralPath $packageConfig) -and (Test-Path -LiteralPath $pluginConfig))) {
        throw 'Flutter pub get failed before writing package metadata. Check the SDK and Windows Developer Mode.'
      }
      $plugins = Get-Content -Raw -LiteralPath $pluginConfig | ConvertFrom-Json
      if (-not $plugins.plugins.android.Count) { throw 'Flutter did not resolve the Android plugins.' }
      Write-Host 'Android plugin metadata is ready. Building the APK without resolving Windows desktop symlinks.'
    }
    & $flutterExecutable build apk --debug --no-pub "--dart-define=API_BASE_URL=$ApiBaseUrl"
    if ($LASTEXITCODE -ne 0) { throw "Android build failed for $project. Staging files are in $staging." }
    $apk = Join-Path $OutputRoot "$project-debug.apk"
    Copy-Item -LiteralPath 'build\app\outputs\flutter-apk\app-debug.apk' -Destination $apk -Force
    Write-Host $apk
  } finally {
    Pop-Location
  }
}
