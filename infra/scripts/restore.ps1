<#
.SYNOPSIS
    Hezar Roosta Encrypted Restore Script (PowerShell / Windows & Hybrid Hosts)
.DESCRIPTION
    1. Verifies outer encrypted archive SHA-256 checksum BEFORE decryption.
    2. Decrypts using OpenSSL AES-256-CBC (PBKDF2 100,000 iterations).
    3. Verifies inner checksums.sha256 for every file before restoring.
    4. Restores SQLite/PostgreSQL database and storage files, then verifies post-restore SHA-256.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile,

    [ValidateSet("sqlite", "postgres")]
    [string]$Mode = "sqlite",

    [string]$TargetDbPath = "",
    [string]$TargetStoragePath = "",
    [string]$EncryptionKey = $env:BACKUP_ENCRYPTION_KEY,
    [string]$PostgresContainer = "hr-postgres",
    [string]$DbName = "hezar_roosta",
    [string]$DbUser = "hezar_app"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Resolve-ToolPath {
    param([string[]]$Candidates)
    foreach ($candidate in $Candidates) {
        $cmd = Get-Command $candidate -ErrorAction SilentlyContinue
        if ($cmd) { return $cmd.Source }
        if (Test-Path $candidate) { return $candidate }
    }
    return $null
}

if (-not (Test-Path $BackupFile)) {
    throw "Backup file not found: $BackupFile"
}
$ShaSidecar = "$BackupFile.sha256"
if (-not (Test-Path $ShaSidecar)) {
    throw "SHA-256 sidecar file missing: $ShaSidecar"
}
if ([string]::IsNullOrWhiteSpace($EncryptionKey)) {
    throw "BACKUP_ENCRYPTION_KEY (or -EncryptionKey) must be provided."
}

# 1. Verify encrypted archive SHA-256 BEFORE decryption
$ExpectedOuterLine = (Get-Content -Path $ShaSidecar -Raw).Trim()
$ExpectedOuterHash = ($ExpectedOuterLine -split "\s+")[0].ToLowerInvariant()
$ActualOuterHash = (Get-FileHash -Path $BackupFile -Algorithm SHA256).Hash.ToLowerInvariant()
if ($ExpectedOuterHash -ne $ActualOuterHash) {
    throw "INTEGRITY CHECK FAILED: Encrypted archive SHA-256 mismatch! Expected=$ExpectedOuterHash Actual=$ActualOuterHash"
}

$OpenSslExe = Resolve-ToolPath @(
    "openssl",
    "C:\laragon\bin\git\usr\bin\openssl.exe",
    "C:\Program Files\Git\usr\bin\openssl.exe"
)
if (-not $OpenSslExe) { throw "OpenSSL binary not found." }

$TarExe = Resolve-ToolPath @("tar", "$env:SystemRoot\System32\tar.exe")
if (-not $TarExe) { throw "tar executable not found." }

$StagingDir = Join-Path ([System.IO.Path]::GetTempPath()) ("hr-restore-" + [Guid]::NewGuid().ToString("N"))
$null = New-Item -ItemType Directory -Path $StagingDir -Force

try {
    $PayloadTarGz = Join-Path $StagingDir "payload.tar.gz"
    $PrevKeyEnv = $env:HR_BACKUP_PASS
    $env:HR_BACKUP_PASS = $EncryptionKey
    try {
        & $OpenSslExe enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass env:HR_BACKUP_PASS -in $BackupFile -out $PayloadTarGz
        if ($LASTEXITCODE -ne 0) { throw "OpenSSL decryption failed (wrong key or corrupted archive)." }
    } finally {
        $env:HR_BACKUP_PASS = $PrevKeyEnv
    }

    & $TarExe -xzf $PayloadTarGz -C $StagingDir
    if ($LASTEXITCODE -ne 0) { throw "tar extraction failed." }

    # 2. Verify inner checksums.sha256 for all extracted files
    $ChecksumPath = Join-Path $StagingDir "checksums.sha256"
    if (-not (Test-Path $ChecksumPath)) {
        throw "Inner checksums.sha256 missing from archive."
    }

    $ExpectedMap = @{}
    foreach ($Line in Get-Content -Path $ChecksumPath) {
        if ([string]::IsNullOrWhiteSpace($Line)) { continue }
        $Parts = $Line -split "\s+", 2
        $ExpectedHash = $Parts[0].Trim().ToLowerInvariant()
        $RelPath = $Parts[1].Trim()
        $FullExtracted = Join-Path $StagingDir ($RelPath.Replace("/", "\"))
        if (-not (Test-Path $FullExtracted)) {
            throw "Missing file in extracted archive: $RelPath"
        }
        $ActualHash = (Get-FileHash -Path $FullExtracted -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($ActualHash -ne $ExpectedHash) {
            throw "INNER CHECKSUM MISMATCH for ${RelPath}: Expected=$ExpectedHash Actual=$ActualHash"
        }
        $ExpectedMap[$RelPath] = $ExpectedHash
    }

    # 3. Restore Database & Storage
    if ($Mode -eq "sqlite") {
        if ([string]::IsNullOrWhiteSpace($TargetDbPath)) {
            throw "-TargetDbPath is required in sqlite mode."
        }
        $DbParent = Split-Path -Path $TargetDbPath -Parent
        if (-not (Test-Path $DbParent)) {
            $null = New-Item -ItemType Directory -Path $DbParent -Force
        }
        if (Test-Path $TargetDbPath) {
            Copy-Item -Path $TargetDbPath -Destination "$TargetDbPath.pre-restore.bak" -Force
        }
        $RestoredSrcDb = Join-Path $StagingDir "db\database.sqlite"
        Copy-Item -Path $RestoredSrcDb -Destination $TargetDbPath -Force

        # Post-restore DB checksum verification
        $PostDbHash = (Get-FileHash -Path $TargetDbPath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($PostDbHash -ne $ExpectedMap["db/database.sqlite"]) {
            throw "Post-restore DB SHA-256 verification failed!"
        }
    } else {
        $DockerExe = Resolve-ToolPath @("docker")
        if (-not $DockerExe) { throw "docker CLI not found for PostgreSQL restore mode." }
        $PgDumpFile = Join-Path $StagingDir "db\postgres.dump"
        & $DockerExe cp $PgDumpFile "${PostgresContainer}:/tmp/hr_restore.dump"
        & $DockerExe exec $PostgresContainer pg_restore --clean --if-exists --no-owner -U $DbUser -d $DbName /tmp/hr_restore.dump
        $RestoreCode = $LASTEXITCODE
        & $DockerExe exec $PostgresContainer rm -f /tmp/hr_restore.dump
        if ($RestoreCode -ne 0) { throw "pg_restore failed." }
    }

    if (-not [string]::IsNullOrWhiteSpace($TargetStoragePath)) {
        $StorageSrc = Join-Path $StagingDir "storage"
        if (-not (Test-Path $TargetStoragePath)) {
            $null = New-Item -ItemType Directory -Path $TargetStoragePath -Force
        }
        if (Test-Path $StorageSrc) {
            Copy-Item -Path (Join-Path $StorageSrc "*") -Destination $TargetStoragePath -Recurse -Force -ErrorAction SilentlyContinue
        }
        foreach ($RelKey in $ExpectedMap.Keys | Where-Object { $_ -like "storage/*" }) {
            $SubRel = $RelKey.Substring("storage/".Length).Replace("/", "\")
            $TargetFile = Join-Path $TargetStoragePath $SubRel
            $PostFileHash = (Get-FileHash -Path $TargetFile -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($PostFileHash -ne $ExpectedMap[$RelKey]) {
                throw "Post-restore storage SHA-256 mismatch for $SubRel"
            }
        }
    }

    Write-Output "RESTORE_VERIFIED_OK ($($ExpectedMap.Count) files verified)"
} finally {
    if (Test-Path $StagingDir) {
        Remove-Item -Path $StagingDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
