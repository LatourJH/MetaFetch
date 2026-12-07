[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$ProfilePath
)

$ErrorActionPreference = "Stop"
if (-not [System.IO.Path]::IsPathRooted($ProfilePath)) {
    throw "ProfilePath must be an absolute path to your Zotero profile directory."
}
if (-not (Test-Path -LiteralPath $ProfilePath -PathType Container)) {
    throw "The Zotero profile directory was not found: $ProfilePath"
}
if (Get-Process -Name "zotero" -ErrorAction SilentlyContinue) {
    throw "Close Zotero before installing the development source proxy, then run this script again."
}

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$manifest = Get-Content -LiteralPath (Join-Path $projectRoot "manifest.json") -Raw | ConvertFrom-Json
$extensionsPath = Join-Path $ProfilePath "extensions"
[System.IO.Directory]::CreateDirectory($extensionsPath) | Out-Null
$proxyPath = Join-Path $extensionsPath $manifest.applications.zotero.id

if (Test-Path -LiteralPath $proxyPath -PathType Leaf) {
    $existingPath = (Get-Content -LiteralPath $proxyPath -Raw).Trim()
    if ($existingPath -eq $projectRoot) {
        Write-Output "The MetaFetch source proxy already points to this project."
        return
    }
    throw "A different extension proxy already uses this ID: $proxyPath"
}

$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
[System.IO.File]::WriteAllText($proxyPath, $projectRoot, $utf8NoBom)
Write-Output "Created the MetaFetch source proxy at $proxyPath"
Write-Output "Restart Zotero to load the source. If this is the first proxy in this profile, follow the one-time prefs.js refresh steps in README.md."
