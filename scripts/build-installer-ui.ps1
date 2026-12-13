$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$source = Join-Path $repo 'desktop\FullWidthHeader.rc'
$outputDir = Join-Path $repo 'artifacts\installer-ui'
$resource = Join-Path $outputDir 'FullWidthHeader.res'
$output = Join-Path $outputDir 'FullWidthHeader.dll'
$windowsKit = Join-Path "${env:ProgramFiles(x86)}" 'Windows Kits\10'
$sdkInclude = Get-ChildItem (Join-Path $windowsKit 'Include') -Directory -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -match '^\d+(\.\d+)+$' } |
  Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1

if (!$sdkInclude) { throw 'Windows SDK headers were not found.' }
$rc = Get-ChildItem (Join-Path $windowsKit 'bin\*\x64\rc.exe') -ErrorAction SilentlyContinue |
  Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
$link = Get-ChildItem "$env:ProgramFiles\Microsoft Visual Studio\2022\*\VC\Tools\MSVC\*\bin\Hostx64\x64\link.exe" -ErrorAction SilentlyContinue |
  Sort-Object FullName -Descending | Select-Object -First 1
if (!$rc) { throw 'Windows SDK resource compiler (rc.exe) was not found.' }
if (!$link) { throw 'Visual Studio resource linker (link.exe) was not found.' }

New-Item -ItemType Directory -Force $outputDir | Out-Null
Remove-Item $resource,$output -Force -ErrorAction SilentlyContinue
$rcArgs = @('/nologo')
foreach ($dir in @((Join-Path $repo 'desktop'), (Join-Path $sdkInclude.FullName 'um'), (Join-Path $sdkInclude.FullName 'shared'),
    (Join-Path $sdkInclude.FullName 'winrt'), (Join-Path $sdkInclude.FullName 'ucrt'))) {
  if (Test-Path $dir) { $rcArgs += @('/i', $dir) }
}
$rcArgs += @('/fo', $resource, $source)
$rcOutput = & $rc.FullName @rcArgs 2>&1
$rcExitCode = $LASTEXITCODE
$rcOutput | ForEach-Object { Write-Host $_ }
if ($rcExitCode -ne 0) { throw "Resource compilation failed ($rcExitCode): $($rcOutput -join ' | ')" }
$linkOutput = & $link.FullName /nologo /dll /noentry /machine:x86 "/out:$output" $resource 2>&1
$linkExitCode = $LASTEXITCODE
$linkOutput | ForEach-Object { Write-Host $_ }
if ($linkExitCode -ne 0) { throw "Full-width installer UI linking failed ($linkExitCode): $($linkOutput -join ' | ')" }
if (!(Test-Path $output)) { throw 'Full-width installer UI was not created.' }
Write-Host "Built full-width installer header resource: $output"
