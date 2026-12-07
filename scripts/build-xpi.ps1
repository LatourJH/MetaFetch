[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$manifestPath = Join-Path $projectRoot "manifest.json"
if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) {
    throw "manifest.json was not found in the project root."
}

$manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
$distPath = Join-Path $projectRoot "dist"
[System.IO.Directory]::CreateDirectory($distPath) | Out-Null
$xpiPath = Join-Path $distPath ("MetaFetch-{0}.xpi" -f $manifest.version)
if (Test-Path -LiteralPath $xpiPath) {
    Remove-Item -LiteralPath $xpiPath -Force
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::Open(
    $xpiPath,
    [System.IO.Compression.ZipArchiveMode]::Create
)

try {
    $roots = @("manifest.json", "bootstrap.js", "src", "locale")
    foreach ($relativeRoot in $roots) {
        $sourcePath = Join-Path $projectRoot $relativeRoot
        if (-not (Test-Path -LiteralPath $sourcePath)) {
            throw "Required plugin path is missing: $relativeRoot"
        }

        $files = if (Test-Path -LiteralPath $sourcePath -PathType Container) {
            Get-ChildItem -LiteralPath $sourcePath -File -Recurse
        } else {
            @(Get-Item -LiteralPath $sourcePath)
        }

        foreach ($file in $files) {
            $entryName = $file.FullName.Substring($projectRoot.Length).TrimStart("\", "/").Replace("\", "/")
            $entry = $archive.CreateEntry($entryName, [System.IO.Compression.CompressionLevel]::Optimal)
            $sourceStream = [System.IO.File]::OpenRead($file.FullName)
            $targetStream = $entry.Open()
            try {
                $sourceStream.CopyTo($targetStream)
            } finally {
                $targetStream.Dispose()
                $sourceStream.Dispose()
            }
        }
    }
} finally {
    $archive.Dispose()
}

Write-Output "Created $xpiPath"
