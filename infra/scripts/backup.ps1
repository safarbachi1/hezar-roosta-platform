<#
.SYNOPSIS
    Hezar Roosta Encrypted Backup Script (PowerShell / Windows & Hybrid Hosts)
.DESCRIPTION
    Supports both:
      -Mode sqlite   : Consistent SQLite snapshot + storage directory archive
      -Mode postgres : PostgreSQL pg_dump (via docker exec) + MinIO/storage archive
    Encrypts the compressed archive using OpenSSL AES-256-CBC (PBKDF2 100,000 iters)
    and generates SHA-256 checksums for both inner files and the final encrypted archive.
#>
[CmdletBinding()]
param(
    [ValidateSet("sqlite", "postgres")]
    [string]$Mode = "sqlite",

    [string]$SqlitePath = "",
    [string]$StoragePath = "",
    [string]$OutputDir = "",
    [string]$EncryptionKey = $env:BACKUP_ENCRYPTION_KEY,
    [int]$RetentionDays = 30,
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

if ([string]::IsNullOrWhiteSpace($EncryptionKey) -or $EncryptionKey.Length -lt 12) {
    throw "BACKUP_ENCRYPTION_KEY (or -EncryptionKey) must be provided and at least 12 characters."
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
if ([string]::IsNullOrWhiteSpace($OutputDir)) {
    $OutputDir = Join-Path $RepoRoot "infra\backups"
}
if ([string]::IsNullOrWhiteSpace($SqlitePath)) {
    $SqlitePath = Join-Path $RepoRoot "backend\database\database.sqlite"
}
if ([string]::IsNullOrWhiteSpace($StoragePath)) {
    $StoragePath = Join-Path $RepoRoot "backend\storage\app"
}

$OpenSslExe = Resolve-ToolPath @(
    "openssl",
    "C:\laragon\bin\git\usr\bin\openssl.exe",
    "C:\Program Files\Git\usr\bin\openssl.exe"
)
if (-not $OpenSslExe) {
    throw "OpenSSL binary not found. Install Git/OpenSSL or add openssl.exe to PATH."
}

$PythonExe = Resolve-ToolPath @(
    "python",
    "C:\laragon\bin\python\python-3.13\python.exe"
)
$TarExe = Resolve-ToolPath @("tar", "$env:SystemRoot\System32\tar.exe")
if (-not $TarExe) {
    throw "tar executable not found."
}

$Timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$ArchiveName = "hezar-roosta-$Mode-$Timestamp.tar.gz.enc"
$null = New-Item -ItemType Directory -Path $OutputDir -Force
$FinalEncPath = Join-Path $OutputDir $ArchiveName

$StagingDir = Join-Path ([System.IO.Path]::GetTempPath()) ("hr-backup-" + [Guid]::NewGuid().ToString("N"))
$DbStageDir = Join-Path $StagingDir "db"
$StorageStageDir = Join-Path $StagingDir "storage"
$null = New-Item -ItemType Directory -Path $DbStageDir, $StorageStageDir -Force

try {
    if ($Mode -eq "sqlite") {
        if (-not (Test-Path $SqlitePath)) {
            throw "SQLite database not found at: $SqlitePath"
        }
        $DestSqlite = Join-Path $DbStageDir "database.sqlite"
        $WalExists = (Test-Path "$SqlitePath-wal") -or (Test-Path "$SqlitePath-shm")
        if ($WalExists -and $PythonExe) {
            # Live WAL-mode DB: use SQLite online backup API to capture committed WAL pages safely
            $PyScript = "import sqlite3, sys; s=sqlite3.connect(sys.argv[1]); d=sqlite3.connect(sys.argv[2]); s.backup(d); d.close(); s.close()"
            & $PythonExe -c $PyScript $SqlitePath $DestSqlite
            if ($LASTEXITCODE -ne 0) { throw "Python SQLite online backup failed." }
        } else {
            Copy-Item -Path $SqlitePath -Destination $DestSqlite -Force
        }
    } else {
        $DestPgDump = Join-Path $DbStageDir "postgres.dump"
        $DockerExe = Resolve-ToolPath @("docker")
        if (-not $DockerExe) {
            throw "docker CLI not found for PostgreSQL backup mode."
        }
        & $DockerExe exec $PostgresContainer pg_dump -Fc -U $DbUser $DbName -f /tmp/hr_pg.dump
        if ($LASTEXITCODE -ne 0) { throw "pg_dump failed inside container $PostgresContainer." }
        & $DockerExe cp "${PostgresContainer}:/tmp/hr_pg.dump" $DestPgDump
        & $DockerExe exec $PostgresContainer rm -f /tmp/hr_pg.dump
    }

    if (Test-Path $StoragePath) {
        Copy-Item -Path (Join-Path $StoragePath "*") -Destination $StorageStageDir -Recurse -Force -ErrorAction SilentlyContinue
    }

    # Build inner SHA-256 manifest for every backed-up file
    $ChecksumLines = New-Object System.Collections.Generic.List[string]
    $Files = Get-ChildItem -Path $DbStageDir, $StorageStageDir -Recurse -File | Sort-Object FullName
    foreach ($File in $Files) {
        $Hash = (Get-FileHash -Path $File.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        $RelPath = $File.FullName.Substring($StagingDir.Length + 1).Replace("\", "/")
        $ChecksumLines.Add("$Hash  $RelPath")
    }
    $ChecksumFile = Join-Path $StagingDir "checksums.sha256"
    [System.IO.File]::WriteAllLines($ChecksumFile, $ChecksumLines, [System.Text.UTF8Encoding]::new($false))

    $ManifestObj = [ordered]@{
        platform      = "hezar-roosta"
        mode          = $Mode
        timestamp_utc = $Timestamp
        cipher        = "aes-256-cbc-pbkdf2-sha256"
        file_count    = $Files.Count
    }
    $ManifestPath = Join-Path $StagingDir "manifest.json"
    [System.IO.File]::WriteAllText($ManifestPath, ($ManifestObj | ConvertTo-Json -Depth 4), [System.Text.UTF8Encoding]::new($false))

    # Compress with tar.gz
    $PayloadTarGz = Join-Path $StagingDir "payload.tar.gz"
    & $TarExe -czf $PayloadTarGz -C $StagingDir db storage checksums.sha256 manifest.json
    if ($LASTEXITCODE -ne 0) { throw "tar compression failed." }

    # Encrypt using OpenSSL AES-256-CBC PBKDF2 without passing key on CLI args
    $PrevKeyEnv = $env:HR_BACKUP_PASS
    $env:HR_BACKUP_PASS = $EncryptionKey
    try {
        & $OpenSslExe enc -aes-256-cbc -pbkdf2 -iter 100000 -salt -pass env:HR_BACKUP_PASS -in $PayloadTarGz -out $FinalEncPath
        if ($LASTEXITCODE -ne 0) { throw "OpenSSL encryption failed." }
    } finally {
        $env:HR_BACKUP_PASS = $PrevKeyEnv
    }

    # Write outer encrypted file SHA-256 sidecar
    $EncHash = (Get-FileHash -Path $FinalEncPath -Algorithm SHA256).Hash.ToLowerInvariant()
    $ShaSidecarPath = "$FinalEncPath.sha256"
    [System.IO.File]::WriteAllText($ShaSidecarPath, "$EncHash  $ArchiveName`n", [System.Text.UTF8Encoding]::new($false))

    # Enforce retention policy
    $Cutoff = (Get-Date).AddDays(-$RetentionDays)
    Get-ChildItem -Path $OutputDir -File | Where-Object {
        ($_.Name -like "*.tar.gz.enc" -or $_.Name -like "*.tar.gz.enc.sha256") -and $_.LastWriteTime -lt $Cutoff
    } | Remove-Item -Force

    Write-Output $FinalEncPath
} finally {
    if (Test-Path $StagingDir) {
        Remove-Item -Path $StagingDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
