[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$manifestPath = Join-Path $projectRoot "manifest.json"
$manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
$distPath = Join-Path $projectRoot "dist"
$releaseXpi = Join-Path $distPath ("MetaFetch-{0}.xpi" -f $manifest.version)
$qaXpi = Join-Path $distPath ("MetaFetch-QA-{0}.xpi" -f $manifest.version)

if (-not (Test-Path -LiteralPath $releaseXpi -PathType Leaf)) {
    throw "Build the release-shaped XPI first: $releaseXpi"
}
if (Test-Path -LiteralPath $qaXpi) {
    throw "The QA XPI already exists. Move or remove it deliberately before rebuilding: $qaXpi"
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$sourceArchive = [System.IO.Compression.ZipFile]::OpenRead($releaseXpi)
$targetArchive = [System.IO.Compression.ZipFile]::Open(
    $qaXpi,
    [System.IO.Compression.ZipArchiveMode]::Create
)

try {
    foreach ($sourceEntry in $sourceArchive.Entries) {
        $targetEntry = $targetArchive.CreateEntry(
            $sourceEntry.FullName,
            [System.IO.Compression.CompressionLevel]::Optimal
        )
        $sourceStream = $sourceEntry.Open()
        $targetStream = $targetEntry.Open()
        try {
            if ($sourceEntry.FullName -eq "manifest.json") {
                $reader = [System.IO.StreamReader]::new($sourceStream, [System.Text.Encoding]::UTF8, $true)
                try {
                    $qaManifest = $reader.ReadToEnd() | ConvertFrom-Json
                } finally {
                    $reader.Dispose()
                }
                $qaManifest.applications.zotero | Add-Member `
                    -NotePropertyName "update_url" `
                    -NotePropertyValue "https://127.0.0.1:1/updates.json" `
                    -Force
                $manifestText = $qaManifest | ConvertTo-Json -Depth 12
                $writer = [System.IO.StreamWriter]::new(
                    $targetStream,
                    [System.Text.UTF8Encoding]::new($false)
                )
                try {
                    $writer.Write($manifestText)
                } finally {
                    $writer.Dispose()
                }
            } else {
                $sourceStream.CopyTo($targetStream)
            }
        } finally {
            $targetStream.Dispose()
            $sourceStream.Dispose()
        }
    }
} catch {
    $targetArchive.Dispose()
    $sourceArchive.Dispose()
    Remove-Item -LiteralPath $qaXpi -Force -ErrorAction SilentlyContinue
    throw
} finally {
    if ($targetArchive) { $targetArchive.Dispose() }
    if ($sourceArchive) { $sourceArchive.Dispose() }
}

Write-Output "Created QA-only package $qaXpi"
Write-Output "Its updater URL points to 127.0.0.1:1; do not distribute it."
