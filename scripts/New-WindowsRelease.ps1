[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $NodeArchive,
    [Parameter(Mandatory)] [string] $NodeSha256
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$archive = Get-Item -LiteralPath $NodeArchive
if ($archive.Name -notmatch '^node-v[0-9]+\.[0-9]+\.[0-9]+-win-x64\.zip$' -or
    $NodeSha256 -notmatch '^[a-fA-F0-9]{64}$' -or
    (Get-FileHash -LiteralPath $archive.FullName -Algorithm SHA256).Hash -ne $NodeSha256) {
    throw 'Supply an official Windows x64 Node.js ZIP and its SHA256 from SHASUMS256.txt.'
}

Push-Location -LiteralPath $repo
try {
    npm.cmd run build
    if ($LASTEXITCODE) { throw 'Dashboard build failed.' }

    $version = (Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json).version
    $temp = New-Item -ItemType Directory -Path (Join-Path $repo ('.data\release-' + [guid]::NewGuid().ToString('N'))) -Force
    $name = "RetroJoe-$version-win-x64"
    $stage = New-Item -ItemType Directory -Path (Join-Path $temp.FullName $name)
    Expand-Archive -LiteralPath $archive.FullName -DestinationPath (Join-Path $temp.FullName 'node')
    $nodeRoot = Join-Path (Join-Path $temp.FullName 'node') $archive.BaseName
    $runtime = New-Item -ItemType Directory -Path (Join-Path $stage.FullName 'runtime')
    Copy-Item -LiteralPath (Join-Path $nodeRoot 'node.exe'), (Join-Path $nodeRoot 'LICENSE') -Destination $runtime.FullName
    $short = @('Open RetroJoe.cmd', 'Stop RetroJoe.cmd', 'Set up RetroJoe.cmd', 'RetroJoe-Desktop.ps1',
        'package.json', 'package-lock.json', 'CHANGELOG.md')
    Copy-Item -LiteralPath $short -Destination $stage.FullName
    Copy-Item -LiteralPath 'scripts\Windows-release-README.txt' -Destination (Join-Path $stage.FullName 'Read me first.txt')
    $source = New-Item -ItemType Directory -Path (Join-Path $stage.FullName 'src')
    Copy-Item -LiteralPath 'src\server', 'src\shared' -Destination $source.FullName -Recurse
    Copy-Item -LiteralPath 'dist' -Destination $stage.FullName -Recurse
    Push-Location -LiteralPath $stage.FullName
    try {
        npm.cmd ci --omit=dev --no-audit --no-fund --ignore-scripts
        if ($LASTEXITCODE) { throw 'Runtime dependency installation failed.' }
    } finally { Pop-Location }

    $out = New-Item -ItemType Directory -Path (Join-Path $repo 'releases') -Force
    $zip = Join-Path $out.FullName ($name + '.zip')
    Compress-Archive -LiteralPath $stage.FullName -DestinationPath $zip -CompressionLevel Optimal -Force
    $digest = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    "$digest  $name.zip" | Set-Content -LiteralPath ($zip + '.sha256') -Encoding ASCII
    Write-Output $zip
} finally { Pop-Location }
