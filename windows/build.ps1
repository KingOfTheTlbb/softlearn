$ErrorActionPreference = 'Stop'
$workspace = Resolve-Path (Join-Path $PSScriptRoot '..')
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if (!(Test-Path -LiteralPath $compiler)) {
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe'
}
function Invoke-Compiler($arguments) {
    & $compiler @arguments
    if ($LASTEXITCODE -ne 0) { throw "csc.exe exited with code $LASTEXITCODE" }
}

$build = Join-Path $PSScriptRoot 'build'
$payload = Join-Path $build 'payload'
New-Item -ItemType Directory -Force -Path $payload | Out-Null
$webFiles = Join-Path $workspace 'app'
foreach ($file in @('index.html', 'style.css', 'app.js', 'questions.js', 'annual.js')) {
    Copy-Item -LiteralPath (Join-Path $webFiles $file) -Destination $payload
}

Add-Type -AssemblyName System.Drawing
$icon = Join-Path $build 'Notebook.ico'
$png = [IO.MemoryStream]::new()
$bitmap = [Drawing.Bitmap]::new(64, 64, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
$canvas = [Drawing.Graphics]::FromImage($bitmap)
$green = [Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(22, 96, 70))
$paper = [Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(224, 243, 200))
$lines = [Drawing.Pen]::new([Drawing.Color]::FromArgb(22, 96, 70), 3)
$canvas.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
$canvas.FillEllipse($green, 1, 1, 62, 62)
$canvas.FillRectangle($paper, 20, 14, 26, 36)
foreach ($y in @(23, 30, 37)) { $canvas.DrawLine($lines, 25, $y, 40, $y) }
$bitmap.Save($png, [Drawing.Imaging.ImageFormat]::Png)
$fileStream = [IO.File]::Create($icon)
$writer = [IO.BinaryWriter]::new($fileStream)
try {
    $writer.Write([UInt16]0)
    $writer.Write([UInt16]1)
    $writer.Write([UInt16]1)
    $writer.Write([Byte]64)
    $writer.Write([Byte]64)
    $writer.Write([UInt16]0)
    $writer.Write([UInt16]1)
    $writer.Write([UInt16]32)
    $writer.Write([UInt32]$png.Length)
    $writer.Write([UInt32]22)
    $writer.Write([Byte[]]$png.ToArray())
} finally {
    $writer.Dispose()
    $fileStream.Dispose()
    $canvas.Dispose()
    $bitmap.Dispose()
    $green.Dispose()
    $paper.Dispose()
    $lines.Dispose()
    $png.Dispose()
}

$common = @('/nologo', '/target:winexe', '/platform:anycpu', '/optimize+', '/codepage:65001',
    '/reference:System.Windows.Forms.dll', "/win32icon:$icon")
$launcher = Join-Path $payload 'Ruankao.exe'
$pathsSource = Join-Path $PSScriptRoot 'AppPaths.cs'
Invoke-Compiler ($common + @("/out:$launcher", (Join-Path $PSScriptRoot 'Launcher.cs'), $pathsSource))

$zip = Join-Path $build 'payload.zip'
Compress-Archive -Path (Join-Path $payload '*') -DestinationPath $zip -Force
$setupOptions = $common + @('/reference:System.Drawing.dll', '/reference:Microsoft.CSharp.dll',
    '/reference:System.IO.Compression.dll', "/resource:$zip,AppPayload")
$setupSource = Join-Path $PSScriptRoot 'Setup.cs'
$releaseDirectory = Join-Path $workspace 'release'
New-Item -ItemType Directory -Force -Path $releaseDirectory | Out-Null
$release = Join-Path $releaseDirectory 'RuankaoPractice-Setup.exe'
$testSetup = Join-Path $build 'SetupTest.exe'
Invoke-Compiler ($setupOptions + @('/define:TEST_BUILD', "/out:$testSetup", $setupSource, $pathsSource))
Invoke-Compiler ($setupOptions + @("/out:$release", $setupSource, $pathsSource))
Get-Item -LiteralPath $release | Select-Object FullName, Length
