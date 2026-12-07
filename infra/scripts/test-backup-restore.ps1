<#
.SYNOPSIS
    Automated End-to-End Test for Encrypted Backup & Restore (SHA-256 Verified)
.DESCRIPTION
    1. Creates an isolated sample SQLite database (with Persian UTF-8 & geospatial rows)
       and sample private storage files.
    2. Computes pre-backup SHA-256 checksums of all source artifacts.
    3. Runs backup.ps1 to produce an AES-256-CBC PBKDF2 encrypted archive + .sha256 sidecar.
    4. Verifies the archive is encrypted (not plaintext SQLite/tar) and verifies tamper rejection.
    5. Runs restore.ps1 into a clean target directory.
    6. Verifies post-restore SHA-256 checksums match 100% AND validates restored SQLite data.
#>
[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$BackupScript = Join-Path $PSScriptRoot "backup.ps1"
$RestoreScript = Join-Path $PSScriptRoot "restore.ps1"

$PythonExe = (Get-Command python -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -ErrorAction SilentlyContinue)
if (-not $PythonExe -and (Test-Path "C:\laragon\bin\python\python-3.13\python.exe")) {
    $PythonExe = "C:\laragon\bin\python\python-3.13\python.exe"
}
if (-not $PythonExe) {
    throw "Python 3 is required to create and verify the sample SQLite database."
}

$TestRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("hr-backup-test-" + [Guid]::NewGuid().ToString("N"))
$SrcDb = Join-Path $TestRoot "source\hezar_test.sqlite"
$SrcStorage = Join-Path $TestRoot "source\storage"
$BackupOutDir = Join-Path $TestRoot "backups"
$RestoreDb = Join-Path $TestRoot "restored\hezar_test.sqlite"
$RestoreStorage = Join-Path $TestRoot "restored\storage"
$TestKey = "HezarRoosta-Test-AES256-Key-2026!"

$null = New-Item -ItemType Directory -Path (Split-Path $SrcDb -Parent), (Join-Path $SrcStorage "documents"), (Join-Path $SrcStorage "photos"), $BackupOutDir -Force

try {
    Write-Host "=== 1. Creating sample SQLite DB & private storage files ==="
    $SeedPy = @"
import sqlite3, sys
conn = sqlite3.connect(sys.argv[1])
cur = conn.cursor()
cur.execute('CREATE TABLE villages (id INTEGER PRIMARY KEY, name TEXT NOT NULL, province TEXT NOT NULL, lat REAL, lng REAL, score REAL)')
cur.execute('INSERT INTO villages (name, province, lat, lng, score) VALUES (?, ?, ?, ?, ?)', ('روستای نمونه بهاران', 'فارس', 29.5918, 52.5837, 87.5))
cur.execute('INSERT INTO villages (name, province, lat, lng, score) VALUES (?, ?, ?, ?, ?)', ('روستای ساحلی بندر', 'هرمزگان', 27.1865, 56.2808, 91.2))
conn.commit()
conn.close()
"@
    & $PythonExe -c $SeedPy $SrcDb
    if ($LASTEXITCODE -ne 0) { throw "Failed to seed sample SQLite database." }

    [System.IO.File]::WriteAllText((Join-Path $SrcStorage "documents\feasibility-report.txt"), "Hezar Roosta Confidential Feasibility Dossier - طرح هزار روستا`n", [System.Text.UTF8Encoding]::new($false))
    [System.IO.File]::WriteAllBytes((Join-Path $SrcStorage "photos\site-gps-sample.bin"), [byte[]](0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x48, 0x52))

    # Record pre-backup SHA-256 hashes
    $PreDbHash = (Get-FileHash -Path $SrcDb -Algorithm SHA256).Hash.ToLowerInvariant()
    $PreDocHash = (Get-FileHash -Path (Join-Path $SrcStorage "documents\feasibility-report.txt") -Algorithm SHA256).Hash.ToLowerInvariant()
    $PrePhotoHash = (Get-FileHash -Path (Join-Path $SrcStorage "photos\site-gps-sample.bin") -Algorithm SHA256).Hash.ToLowerInvariant()

    Write-Host "Pre-backup DB SHA-256   : $PreDbHash"
    Write-Host "Pre-backup Doc SHA-256  : $PreDocHash"
    Write-Host "Pre-backup Photo SHA-256: $PrePhotoHash"

    Write-Host "=== 2. Running encrypted backup (backup.ps1) ==="
    $EncryptedFile = & $BackupScript -Mode sqlite -SqlitePath $SrcDb -StoragePath $SrcStorage -OutputDir $BackupOutDir -EncryptionKey $TestKey
    if (-not (Test-Path $EncryptedFile) -or -not (Test-Path "$EncryptedFile.sha256")) {
        throw "Backup output or .sha256 sidecar missing."
    }
    Write-Host "Encrypted backup artifact: $EncryptedFile"

    # Verify OpenSSL salted encryption header ("Salted__")
    $HeaderBytes = [System.IO.File]::ReadAllBytes($EncryptedFile)[0..7]
    $HeaderAscii = [System.Text.Encoding]::ASCII.GetString($HeaderBytes)
    if ($HeaderAscii -ne "Salted__") {
        throw "Encryption check failed: expected OpenSSL 'Salted__' header, got '$HeaderAscii'"
    }
    Write-Host "Encryption header verified: OpenSSL AES-256-CBC (Salted__)"

    Write-Host "=== 3. Negative tamper-detection test ==="
    $TamperedCopy = "$EncryptedFile.tampered.enc"
    Copy-Item -Path $EncryptedFile -Destination $TamperedCopy -Force
    Copy-Item -Path "$EncryptedFile.sha256" -Destination "$TamperedCopy.sha256" -Force
    $Bytes = [System.IO.File]::ReadAllBytes($TamperedCopy)
    $Bytes[$Bytes.Length - 1] = $Bytes[$Bytes.Length - 1] -bxor 0xFF
    [System.IO.File]::WriteAllBytes($TamperedCopy, $Bytes)

    $TamperRejected = $false
    try {
        $null = & $RestoreScript -BackupFile $TamperedCopy -Mode sqlite -TargetDbPath $RestoreDb -TargetStoragePath $RestoreStorage -EncryptionKey $TestKey
    } catch {
        $TamperRejected = $true
    }
    if (-not $TamperRejected) {
        throw "SECURITY FAILURE: Tampered backup was NOT rejected!"
    }
    Write-Host "Tamper detection verified: corrupted archive rejected before decryption."

    Write-Host "=== 4. Running verified restore (restore.ps1) ==="
    $RestoreOut = & $RestoreScript -BackupFile $EncryptedFile -Mode sqlite -TargetDbPath $RestoreDb -TargetStoragePath $RestoreStorage -EncryptionKey $TestKey
    Write-Host "Restore output: $RestoreOut"

    # Compute post-restore SHA-256 hashes
    $PostDbHash = (Get-FileHash -Path $RestoreDb -Algorithm SHA256).Hash.ToLowerInvariant()
    $PostDocHash = (Get-FileHash -Path (Join-Path $RestoreStorage "documents\feasibility-report.txt") -Algorithm SHA256).Hash.ToLowerInvariant()
    $PostPhotoHash = (Get-FileHash -Path (Join-Path $RestoreStorage "photos\site-gps-sample.bin") -Algorithm SHA256).Hash.ToLowerInvariant()

    Write-Host "Post-restore DB SHA-256   : $PostDbHash"
    Write-Host "Post-restore Doc SHA-256  : $PostDocHash"
    Write-Host "Post-restore Photo SHA-256: $PostPhotoHash"

    if ($PreDbHash -ne $PostDbHash -or $PreDocHash -ne $PostDocHash -or $PrePhotoHash -ne $PostPhotoHash) {
        throw "SHA-256 mismatch between pre-backup and post-restore files!"
    }

    # Verify restored SQLite data & PRAGMA integrity_check
    $VerifyPy = @"
import sqlite3, sys
conn = sqlite3.connect(sys.argv[1])
cur = conn.cursor()
integrity = cur.execute('PRAGMA integrity_check').fetchone()[0]
count = cur.execute('SELECT COUNT(*) FROM villages').fetchone()[0]
names = [r[0] for r in cur.execute('SELECT name FROM villages ORDER BY id').fetchall()]
conn.close()
assert integrity == 'ok', f'SQLite integrity failed: {integrity}'
assert count == 2, f'Expected 2 rows, got {count}'
print(f'SQLite integrity={integrity}, rows={count}, sample={names[0]}')
"@
    & $PythonExe -c $VerifyPy $RestoreDb
    if ($LASTEXITCODE -ne 0) { throw "Restored SQLite verification failed." }

    Write-Host "=== ALL BACKUP & RESTORE TESTS PASSED (100% SHA-256 MATCH) ==="
} finally {
    if (Test-Path $TestRoot) {
        Remove-Item -Path $TestRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}
