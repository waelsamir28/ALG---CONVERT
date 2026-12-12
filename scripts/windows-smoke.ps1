param([string] $Folder = "$PSScriptRoot\..\artifacts\win-x64")
$ErrorActionPreference = 'Stop'
$Folder = (Resolve-Path $Folder).Path
$exe = Join-Path $Folder 'alg-convert.exe'
$temp = Join-Path $env:TEMP ('alg-test-' + [guid]::NewGuid().ToString('N'))
New-Item $temp -ItemType Directory | Out-Null
try {
    Copy-Item (Join-Path $Folder 'wwwroot\art\alg.png') (Join-Path $temp 'valid.png')
    $hash = (Get-FileHash (Join-Path $temp 'valid.png')).Hash
    $process = Start-Process -FilePath $exe -WorkingDirectory $temp -ArgumentList '*.png','--to','jpg' -PassThru
    if (!$process.WaitForExit(90000)) {throw 'CLI did not finish within 90 seconds'}
    if ($process.ExitCode -ne 0) {throw "CLI failed with code $($process.ExitCode)"}
    $bytes = [IO.File]::ReadAllBytes((Join-Path $temp 'valid.jpg'))
    if ($bytes[0] -ne 255 -or $bytes[1] -ne 216) {throw 'Invalid JPEG output'}
    if ($hash -ne (Get-FileHash (Join-Path $temp 'valid.png')).Hash) {throw 'Unexpected change to original'}
    Write-Output 'Passed: Windows CLI local PNG to JPEG, source unchanged.'
} finally {
    Remove-Item $temp -Force -Recurse
}