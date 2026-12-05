<#
.SYNOPSIS
  Assemble a flat release-assets folder with SHA256SUMS.txt for manual upload.

.DESCRIPTION
  PowerShell 5.1-safe helper for the v0.4.2 manual-upload path. It collects
  release artifacts (*.exe, *.msi, *.AppImage, *.deb, *.apk) recursively from
  -ArtifactDir (plus an optional explicit -ApkPath), checks that every
  filename contains the -Version string, copies the files flat into -OutDir
  (default: <ArtifactDir>\release-assets), and writes SHA256SUMS.txt there in
  the workflow sha256sum format: "<lowercase hex hash>  <filename>" (two
  spaces), one line per copied file, sorted by filename.

  Deterministic and offline: no network, no clock, no randomness. Aborts
  before copying anything when there are no artifacts, when two source files
  share a basename (the flat copy would collide), or when a filename does not
  contain -Version (unless -AllowVersionMismatch is given). SHA256SUMS.txt
  itself is never collected, and files already inside -OutDir are excluded
  from the recursive scan so a re-run does not ingest its own output.

  Supports -WhatIf (via SupportsShouldProcess): prints the artifacts, sizes
  and hashes and lists every copy/write it would perform, but creates and
  writes nothing. Validation failures still exit non-zero under -WhatIf.

.PARAMETER ArtifactDir
  Directory scanned recursively for artifacts. Required.

.PARAMETER Version
  Version string every filename must contain. Default: 0.4.2.
  A leading "v" (for example v0.4.2) is stripped before checking.

.PARAMETER OutDir
  Flat destination folder for the copied artifacts and SHA256SUMS.txt.
  Default: <ArtifactDir>\release-assets.

.PARAMETER ApkPath
  Optional extra file to include (typically a .apk built elsewhere, outside
  ArtifactDir). Missing files are an error; a file already found under
  ArtifactDir is not duplicated.

.PARAMETER AllowVersionMismatch
  Copy and succeed even when a filename does not contain -Version.
  The mismatches are still printed as warnings.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\assemble-release.ps1 -ArtifactDir .\target\release\bundle

  Assemble the default 0.4.2 artifacts into <ArtifactDir>\release-assets.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\assemble-release.ps1 -ArtifactDir .\bundle -Version 0.4.2 -ApkPath .\topos_0.4.2_arm64.apk -WhatIf

  Preview the assembly, including the separately built APK, without writing.

.NOTES
  Exit codes: 0 = success (or a clean -WhatIf preview); 1 = missing input,
  zero artifacts, basename collision, version mismatch, or IO failure.
#>
[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'None')]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$ArtifactDir,

    [string]$Version = '0.4.2',

    [string]$OutDir,

    [string]$ApkPath,

    [switch]$AllowVersionMismatch
)

$ErrorActionPreference = 'Stop'

function Resolve-FullPath {
    param([Parameter(Mandatory = $true)][string]$Path)
    if ([System.IO.Path]::IsPathRooted($Path)) {
        return [System.IO.Path]::GetFullPath($Path)
    }
    return [System.IO.Path]::GetFullPath((Join-Path -Path $PWD.Path -ChildPath $Path))
}

function Get-Sha256HexLower {
    param([Parameter(Mandatory = $true)][string]$Path)
    # Deliberately not Get-FileHash: in PowerShell 5.1 a propagated -WhatIf
    # preference makes Get-FileHash return an object whose Hash is null.
    # Hashing is read-only and must still work under -WhatIf (the preview
    # shows the hashes that would be written), so compute SHA-256 directly.
    # The hex output is identical to (Get-FileHash -Algorithm SHA256).Hash.
    $stream = [System.IO.File]::OpenRead($Path)
    try {
        $sha256 = [System.Security.Cryptography.SHA256]::Create()
        try {
            $bytes = $sha256.ComputeHash($stream)
        }
        finally {
            $sha256.Dispose()
        }
    }
    finally {
        $stream.Dispose()
    }
    return ([System.BitConverter]::ToString($bytes) -replace '-', '').ToLowerInvariant()
}

# --- Resolve inputs ----------------------------------------------------------
$Version = $Version.Trim()
if ($Version.Length -gt 1) {
    $first = $Version.Substring(0, 1)
    if (($first -eq 'v' -or $first -eq 'V') -and [char]::IsDigit($Version[1])) {
        $Version = $Version.Substring(1)
    }
}
if ([string]::IsNullOrWhiteSpace($Version)) {
    Write-Host "ERROR: -Version must not be empty." -ForegroundColor Red
    exit 1
}

if (-not (Test-Path -LiteralPath $ArtifactDir -PathType Container)) {
    Write-Host "ERROR: ArtifactDir not found or not a directory: $ArtifactDir" -ForegroundColor Red
    exit 1
}
$ArtifactDirResolved = (Resolve-Path -LiteralPath $ArtifactDir).ProviderPath

if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDirResolved = Join-Path -Path $ArtifactDirResolved -ChildPath 'release-assets'
}
else {
    $OutDirResolved = Resolve-FullPath -Path $OutDir
}
$OutDirPrefix = $OutDirResolved.TrimEnd('\') + '\'

# --- Collect artifacts -------------------------------------------------------
$extensions = @('.exe', '.msi', '.appimage', '.deb', '.apk')

$files = @(Get-ChildItem -LiteralPath $ArtifactDirResolved -Recurse -File | Where-Object {
    $ext = $_.Extension.ToLowerInvariant()
    if ($extensions -notcontains $ext) { return $false }
    if ($_.Name -eq 'SHA256SUMS.txt') { return $false }
    if ($_.FullName.StartsWith($OutDirPrefix, [System.StringComparison]::OrdinalIgnoreCase)) { return $false }
    return $true
})

if (-not [string]::IsNullOrWhiteSpace($ApkPath)) {
    if (-not (Test-Path -LiteralPath $ApkPath -PathType Leaf)) {
        Write-Host "ERROR: ApkPath not found or not a file: $ApkPath" -ForegroundColor Red
        exit 1
    }
    $apkFile = Get-Item -LiteralPath $ApkPath
    $apkFull = (Resolve-Path -LiteralPath $ApkPath).ProviderPath
    if ($apkFile.Name -eq 'SHA256SUMS.txt') {
        Write-Host "ERROR: ApkPath must not be SHA256SUMS.txt." -ForegroundColor Red
        exit 1
    }
    if ($extensions -notcontains $apkFile.Extension.ToLowerInvariant()) {
        Write-Warning "ApkPath extension '$($apkFile.Extension)' is not an expected artifact extension; including it anyway: $apkFull"
    }
    $already = $false
    foreach ($existing in $files) {
        if ([string]::Equals($existing.FullName, $apkFull, [System.StringComparison]::OrdinalIgnoreCase)) {
            $already = $true
        }
    }
    if (-not $already) {
        $files += $apkFile
    }
}

# --- Validate: at least one artifact, no basename collisions -----------------
if ($files.Count -eq 0) {
    Write-Host "ERROR: No artifacts found under $ArtifactDirResolved (extensions: $($extensions -join ', '))." -ForegroundColor Red
    exit 1
}

$seen = @{}
$collisions = @()
foreach ($file in $files) {
    $key = $file.Name.ToLowerInvariant()
    if ($seen.ContainsKey($key)) {
        $collisions += $file.Name
    }
    else {
        $seen[$key] = $file.FullName
    }
}
if ($collisions.Count -gt 0) {
    Write-Host "ERROR: Basename collision(s); a flat copy into $OutDirResolved would overwrite files:" -ForegroundColor Red
    foreach ($name in ($collisions | Select-Object -Unique)) {
        Write-Host "  $name"
        foreach ($file in $files) {
            if ($file.Name -eq $name) {
                Write-Host "    $($file.FullName)"
            }
        }
    }
    exit 1
}

# --- Version check (warn list); hashes and sizes -----------------------------
$mismatches = @()
foreach ($file in $files) {
    if ($file.Name.IndexOf($Version, [System.StringComparison]::OrdinalIgnoreCase) -lt 0) {
        $mismatches += $file.Name
        Write-Warning "Version mismatch: '$($file.Name)' does not contain version '$Version'"
    }
}

$records = @()
foreach ($file in $files) {
    $hash = Get-Sha256HexLower -Path $file.FullName
    $records += [PSCustomObject][ordered]@{
        Name     = $file.Name
        MB       = ('{0:F2}' -f ($file.Length / 1MB))
        SHA256   = $hash
        FullName = $file.FullName
        Length   = $file.Length
    }
}
$records = @($records | Sort-Object -Property Name)
$totalMB = '{0:F2}' -f (($records | Measure-Object -Property Length -Sum).Sum / 1MB)

# --- Report: table (name + MB) and per-file hashes ----------------------------
Write-Host "Topos release assembly"
Write-Host "Version:     $Version"
Write-Host "ArtifactDir: $ArtifactDirResolved"
Write-Host "OutDir:      $OutDirResolved"
if ($WhatIfPreference) {
    Write-Host "[WhatIf] -WhatIf set: no directory will be created and no file will be copied or written."
}
Write-Host ""
$tableText = ($records | Format-Table -Property Name, MB, SHA256 -AutoSize | Out-String)
Write-Host $tableText.TrimEnd()
Write-Host "Hashes (SHA256SUMS.txt preview, $($records.Count) file(s), $totalMB MB total):"
foreach ($record in $records) {
    Write-Host "$($record.SHA256)  $($record.Name)"
}

# Version mismatches abort before any copy, unless explicitly allowed.
if ($mismatches.Count -gt 0 -and -not $AllowVersionMismatch) {
    Write-Host "ERROR: $($mismatches.Count) filename(s) do not contain version '$Version': $($mismatches -join ', ')" -ForegroundColor Red
    Write-Host "Re-run with -AllowVersionMismatch to assemble anyway, or fix the artifact filenames."
    if ($WhatIfPreference) {
        foreach ($record in $records) {
            Write-Host "[WhatIf] Would copy: $($record.FullName) -> $(Join-Path -Path $OutDirResolved -ChildPath $record.Name)"
        }
        Write-Host "[WhatIf] Would write: $(Join-Path -Path $OutDirResolved -ChildPath 'SHA256SUMS.txt')"
    }
    exit 1
}
if ($mismatches.Count -gt 0) {
    Write-Host "Continuing despite $($mismatches.Count) version mismatch(es) because -AllowVersionMismatch was given."
}

# --- Copy flat into OutDir ----------------------------------------------------
if (-not (Test-Path -LiteralPath $OutDirResolved -PathType Container)) {
    if ($PSCmdlet.ShouldProcess($OutDirResolved, 'Create output directory')) {
        New-Item -ItemType Directory -Path $OutDirResolved -Force | Out-Null
    }
    else {
        Write-Host "[WhatIf] Would create output directory: $OutDirResolved"
    }
}

foreach ($record in $records) {
    $dest = Join-Path -Path $OutDirResolved -ChildPath $record.Name
    if ([string]::Equals($record.FullName, $dest, [System.StringComparison]::OrdinalIgnoreCase)) {
        Write-Host "Already in OutDir, skipping copy: $($record.Name)"
        continue
    }
    if ($PSCmdlet.ShouldProcess($dest, "Copy artifact '$($record.Name)'")) {
        Copy-Item -LiteralPath $record.FullName -Destination $dest -Force
    }
    else {
        Write-Host "[WhatIf] Would copy: $($record.FullName) -> $dest"
    }
}

# --- Write SHA256SUMS.txt (LF lines, ASCII, two spaces, sorted by name) -------
$shaLines = @($records | ForEach-Object { "$($_.SHA256)  $($_.Name)" })
$shaContent = ($shaLines -join "`n") + "`n"
$shaPath = Join-Path -Path $OutDirResolved -ChildPath 'SHA256SUMS.txt'
if ($PSCmdlet.ShouldProcess($shaPath, 'Write SHA256SUMS.txt')) {
    [System.IO.File]::WriteAllText($shaPath, $shaContent, [System.Text.Encoding]::ASCII)
}
else {
    Write-Host "[WhatIf] Would write: $shaPath ($($shaLines.Count) line(s))"
    foreach ($line in $shaLines) {
        Write-Host "[WhatIf] Would write line: $line"
    }
}

# --- Summary ------------------------------------------------------------------
if ($WhatIfPreference) {
    Write-Host "[WhatIf] Preview only: re-run without -WhatIf to copy $($records.Count) file(s) into $OutDirResolved"
}
else {
    Write-Host "Done: copied $($records.Count) file(s) ($totalMB MB) into $OutDirResolved"
    Write-Host "SHA256SUMS: $shaPath ($($shaLines.Count) line(s))"
}
exit 0
