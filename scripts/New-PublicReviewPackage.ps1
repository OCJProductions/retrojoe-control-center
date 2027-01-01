[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$repo = Split-Path -Parent $PSScriptRoot
$directory = Join-Path $repo 'releases'
$folder = 'RetroJoe-0.2.1-win-x64'
$accepted = Join-Path $directory ($folder + '.zip')
$acceptedDigest = 'd74f1561946e33a9658f13ecec09f22a0ce411343bf861fdc77c3b12ef73a56d'
if ((Get-FileHash -LiteralPath $accepted -Algorithm SHA256).Hash -ne $acceptedDigest) {
    throw 'The source ZIP must be the accepted RetroJoe v0.2.1 GitHub release asset.'
}

$name = $folder + '-public-review.zip'
$output = Join-Path $directory $name
$staging = Join-Path $directory ('.public-review-' + [guid]::NewGuid().ToString('N') + '.tmp')
$prefix = $folder + '/'
$documents = [ordered]@{
    'Read me first.txt' = 'scripts\Windows-release-README.txt'
    'docs/GETTING_STARTED.md' = 'docs\GETTING_STARTED.md'
    'LICENSE.md' = 'LICENSE.md'
    'CONTRIBUTING.md' = 'CONTRIBUTING.md'
    'THIRD_PARTY_NOTICES.md' = 'THIRD_PARTY_NOTICES.md'
}
foreach ($notice in Get-ChildItem -LiteralPath (Join-Path $repo 'licenses') -File) {
    $documents['licenses/' + $notice.Name] = $notice.FullName
}

$source = [IO.Compression.ZipFile]::OpenRead($accepted)
try {
    $target = [IO.Compression.ZipFile]::Open($staging, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($entry in $source.Entries) {
            if (!$entry.FullName.StartsWith($prefix, [StringComparison]::Ordinal)) {
                throw 'The accepted ZIP contains an unexpected path.'
            }
            if ($documents.Contains($entry.FullName.Substring($prefix.Length))) { continue }

            $copy = $target.CreateEntry($entry.FullName, [IO.Compression.CompressionLevel]::Optimal)
            $copy.LastWriteTime = $entry.LastWriteTime
            if ($entry.FullName.EndsWith('/')) { continue }
            $read = $entry.Open()
            try {
                $write = $copy.Open()
                try { $read.CopyTo($write) } finally { $write.Dispose() }
            } finally { $read.Dispose() }
        }

        foreach ($item in $documents.GetEnumerator()) {
            $sourceFile = if ([IO.Path]::IsPathRooted($item.Value)) { $item.Value } else { Join-Path $repo $item.Value }
            $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $target, $sourceFile, ($prefix + $item.Key), [IO.Compression.CompressionLevel]::Optimal
            )
        }
    } finally { $target.Dispose() }
} finally { $source.Dispose() }

$digest = (Get-FileHash -LiteralPath $staging -Algorithm SHA256).Hash.ToLowerInvariant()
Move-Item -LiteralPath $staging -Destination $output -Force
"$digest  $name" | Set-Content -LiteralPath ($output + '.sha256') -Encoding ASCII
Write-Output $output
