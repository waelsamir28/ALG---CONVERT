param([string]$NsisRoot)
$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($NsisRoot)) { $NsisRoot = "${env:ProgramFiles(x86)}\NSIS" }
$include = Join-Path $nsisRoot 'Contrib\UIs'
$source = Join-Path $repo 'desktop\FullWidthHeader.rc'
$outputDir = Join-Path $repo 'artifacts\installer-ui'
$resource = Join-Path $outputDir 'FullWidthHeader.res'
$output = Join-Path $outputDir 'FullWidthHeader.dll'
$sdkInclude = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\Include\*" -Directory -ErrorAction SilentlyContinue |
  Sort-Object FullName -Descending | Select-Object -First 1

if (!(Test-Path (Join-Path $include 'resource.h'))) { throw "NSIS UI headers not found at $include" }
if (!$sdkInclude) { throw 'Windows SDK headers were not found.' }
$rc = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\rc.exe" -ErrorAction SilentlyContinue |
  Sort-Object FullName -Descending | Select-Object -First 1
$link = Get-ChildItem "$env:ProgramFiles\Microsoft Visual Studio\2022\*\VC\Tools\MSVC\*\bin\Hostx64\x64\link.exe" -ErrorAction SilentlyContinue |
  Sort-Object FullName -Descending | Select-Object -First 1
if (!$rc) { throw 'Windows SDK resource compiler (rc.exe) was not found.' }
if (!$link) { throw 'Visual Studio resource linker (link.exe) was not found.' }

New-Item -ItemType Directory -Force $outputDir | Out-Null
Remove-Item $resource,$output -Force -ErrorAction SilentlyContinue
$rcArgs = @('/nologo')
foreach ($dir in @($include, (Join-Path $sdkInclude.FullName 'um'), (Join-Path $sdkInclude.FullName 'shared'),
    (Join-Path $sdkInclude.FullName 'winrt'), (Join-Path $sdkInclude.FullName 'ucrt'))) {
  if (Test-Path $dir) { $rcArgs += @('/i', $dir) }
}
$rcArgs += @('/fo', $resource, $source)
& $rc.FullName @rcArgs
if ($LASTEXITCODE) { throw "Resource compilation failed ($LASTEXITCODE)." }
& $link.FullName /nologo /dll /noentry /machine:x86 "/out:$output" $resource
if ($LASTEXITCODE) { throw "Full-width installer UI linking failed ($LASTEXITCODE)." }
if (!(Test-Path $output)) { throw 'Full-width installer UI was not created.' }
Write-Host "Built full-width installer header resource: $output"
