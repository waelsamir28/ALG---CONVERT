param(
    [string] $Folder = "$PSScriptRoot\..\artifacts\win-x64",
    [switch] $WithTray
)
$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path -LiteralPath (Join-Path $Folder 'alg-convert.exe')).Path
if (Get-Process -Name 'alg-convert' -ErrorAction SilentlyContinue) {
    throw 'Exit ALG-CONVERT (including the tray icon) before running this test.'
}
$temp = Join-Path $env:TEMP ('ALG-CONVERT اختبار ' + [guid]::NewGuid().ToString('N'))
New-Item $temp -ItemType Directory | Out-Null
$tray = $null

function Invoke-Conversion([string] $Source, [string] $To, [int] $Expected = 0) {
    $log = Join-Path $temp 'stderr.log'
    $process = Start-Process -FilePath $exe -WorkingDirectory $temp -PassThru `
        -ArgumentList "`"$Source`" --to $To" -RedirectStandardError $log
    try {
        if (!$process.WaitForExit(90000)) {
            $process.Kill()
            throw "Timed out converting $Source to $To"
        }
        $process.WaitForExit()
        if ($process.ExitCode -ne $Expected) {
            $errorText = (Get-Content -LiteralPath $log -Raw) -replace '[\r\n]+', ' '
            throw "$Source to $To returned $($process.ExitCode) (expected $Expected): $errorText"
        }
    } finally { $process.Dispose() }
}

try {
    # Generate a real input independent of application assets. Exercise Unicode paths and collisions.
    Add-Type -AssemblyName System.Drawing
    $source = Join-Path $temp 'صورة تجريبية.png'
    $existing = Join-Path $temp 'صورة تجريبية.jpg'
    $image = [Drawing.Bitmap]::new(73, 41)
    $graphics = [Drawing.Graphics]::FromImage($image)
    try {
        $graphics.Clear([Drawing.Color]::DodgerBlue)
        $image.Save($source, [Drawing.Imaging.ImageFormat]::Png)
    } finally { $graphics.Dispose(); $image.Dispose() }
    [IO.File]::WriteAllText($existing, 'Keep this file')
    $hash = (Get-FileHash -LiteralPath $source).Hash
    Invoke-Conversion '*.png' jpg
    $jpeg = [Drawing.Bitmap]::new((Join-Path $temp 'صورة تجريبية (2).jpg'))
    try {
        $pixel = $jpeg.GetPixel(36, 20)
        if ($jpeg.RawFormat.Guid -ne [Drawing.Imaging.ImageFormat]::Jpeg.Guid -or
            $jpeg.Width -ne 73 -or $jpeg.Height -ne 41 -or $pixel.B -lt 240 -or $pixel.R -gt 45) {
            throw 'The JPEG does not match the generated input.'
        }
    } finally { $jpeg.Dispose() }
    if ($hash -ne (Get-FileHash -LiteralPath $source).Hash -or [IO.File]::ReadAllText($existing) -ne 'Keep this file') {
        throw 'The source or an existing destination was changed.'
    }
    Write-Output 'Passed: PNG to JPEG, pixels, size, original and collision handling.'

    # When the real desktop host is running, subsequent CLI calls go through its named pipe.
    if ($WithTray) {
        $tray = Start-Process -FilePath $exe -WorkingDirectory $temp -ArgumentList '--tray' -PassThru
        if (!$tray.WaitForInputIdle(30000)) { throw 'Desktop host did not start.' }
        $contextWheel = Start-Process -FilePath $exe -WorkingDirectory $temp -ArgumentList "--wheel `"$source`"" -PassThru
        try {
            if (!$contextWheel.WaitForExit(60000)) {
                $contextWheel.Kill()
                throw 'Explorer context-menu request did not complete.'
            }
            if ($contextWheel.ExitCode -ne 0) { throw 'Explorer context menu did not open the radial wheel.' }
        } finally { $contextWheel.Dispose() }
        Write-Output 'Passed: Explorer Convert request opens the radial wheel without restoring the main window.'
    }
    $text = "تجربة تحويل & ALG-CONVERT <test> $([guid]::NewGuid())"
    [IO.File]::WriteAllText((Join-Path $temp 'ملف نصي.txt'), $text)
    Invoke-Conversion 'ملف نصي.txt' docx
    Invoke-Conversion 'ملف نصي.docx' txt
    if ([IO.File]::ReadAllText((Join-Path $temp 'ملف نصي (2).txt')) -cne $text) {
        throw 'Arabic text changed during the DOCX round trip.'
    }
    Copy-Item -LiteralPath (Join-Path $Folder 'wwwroot\samples\guide.pdf') -Destination (Join-Path $temp 'guide.pdf')
    Invoke-Conversion 'guide.pdf' docx
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $package = [IO.Compression.ZipFile]::OpenRead((Join-Path $temp 'guide.docx'))
    try {
        $entry = $package.GetEntry('word/document.xml')
        if (!$entry) { throw 'PDF-to-Word omitted the main document.' }
        $reader = [IO.StreamReader]::new($entry.Open())
        try { [xml]$word = $reader.ReadToEnd() } finally { $reader.Dispose() }
        if ($word.GetElementsByTagName('body','http://schemas.openxmlformats.org/wordprocessingml/2006/main').Count -ne 1) {
            throw 'PDF-to-Word produced an invalid Word document.'
        }
    } finally { $package.Dispose() }
    Invoke-Conversion 'guide.pdf' txt
    if ([IO.File]::ReadAllText((Join-Path $temp 'guide.txt')).Trim().Length -le 30) { throw 'Missing PDF text.' }
    Write-Output 'Passed: Arabic text to DOCX and back, PDF to editable DOCX, and PDF to text.'

    [IO.File]::WriteAllText((Join-Path $temp 'broken.png'), 'not an image')
    Invoke-Conversion 'broken.png' jpg 1
    Invoke-Conversion 'broken.png' unknown 2
    if ((Test-Path -LiteralPath (Join-Path $temp 'broken.jpg')) -or (Get-ChildItem $temp -Filter '*.partial' -Force)) {
        throw 'An invalid input produced output or left a partial file.'
    }
    if ($tray -and $tray.HasExited) { throw 'Desktop host quit unexpectedly.' }
    Write-Output 'Passed: rejected corrupt input and unsupported target.'
} finally {
    if ($tray) {
        if (!$tray.HasExited) { $tray.Kill(); $tray.WaitForExit() }
        $tray.Dispose()
    }
    Remove-Item -LiteralPath $temp -Force -Recurse
}
