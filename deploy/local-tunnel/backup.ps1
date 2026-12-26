<#
.SYNOPSIS
  Encrypted, verified backup of the live database, with daily/weekly retention and an optional second location.

.DESCRIPTION
  1. pg_dump (custom format, compressed) runs inside the db container as the read-only role kb_backup (or the superuser
     when the roles are not applied yet) and is STREAMED through openssl aes-256-cbc (PBKDF2, 600000 iterations, salt)
     into deploy\local-tunnel\backups\kroybela-<UTC time>[-label].dump.enc. The unencrypted dump never touches the disk.
     The passphrase is read from the environment variable BACKUP_PASSPHRASE (from .env.live), never from the command
     line, never printed.
  2. A SHA-256 checksum (.sha256) and a row-count manifest (.manifest.tsv, table and counts only, no customer data).
  3. RESTORE CHECK: the encrypted file is decrypted into a throwaway database (kb_restore_check_<time>) inside the db
     container, restored in one transaction, every table's row count is compared with the live database, and the
     throwaway database is dropped again. The backup counts as good only if this passes (exit code 0).
  4. Retention: keeps the newest backup of each of the last KEEP_DAILY days (default 7) and of each of the last
     KEEP_WEEKLY weeks (default 4); backups with a label (before-update, ...) are kept 30 days. The same rule is applied
     to OFFSITE_DIR.
  5. OFFSITE_DIR (optional, .env.live or -OffsiteDir): the three files are copied there and re-checked by checksum.
     Use a second physical drive, a USB disk, or a folder that OneDrive / Google Drive / Dropbox syncs. The files are
     already encrypted, so a synced cloud folder is safe. If OFFSITE_DIR is set but cannot be written, the local backup
     stays, a warning is printed and the exit code is 3.

  Exit codes: 0 ok, 1 failed, 2 restore check failed (the file is kept but must not be trusted), 3 offsite copy failed.
  Uploaded product images (volume kroybela-live_uploads) are not part of this file; see DEPLOY_LOCAL_TUNNEL.md.

.PARAMETER Label
  Optional tag in the file name (letters, digits, - and _), e.g. before-update.
.PARAMETER OffsiteDir
  Second location (overrides OFFSITE_DIR from .env.live).
.PARAMETER SkipRestoreCheck
  Do not run the restore check (not recommended).
.PARAMETER DrillFile
  Only run the restore drill on this existing .dump.enc (monthly drill); no new backup is made.
.PARAMETER Container
  Test hook: database container name or id instead of the kroybela-live db container.
.PARAMETER EnvFile
  Test hook: env file (default .env.live next to this script).
.PARAMETER BackupDir
  Test hook: output folder (default deploy\local-tunnel\backups).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\backup.ps1 before-update
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\backup.ps1 -DrillFile deploy\local-tunnel\backups\kroybela-20261224T020000Z.dump.enc
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0)][string]$Label = "",
  [string]$OffsiteDir = "",
  [switch]$SkipRestoreCheck,
  [string]$DrillFile = "",
  [string]$Container = "",
  [string]$EnvFile = "",
  [string]$BackupDir = ""
)
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
if (-not $EnvFile) { $EnvFile = Join-Path $here ".env.live" }
if (-not $BackupDir) { $BackupDir = Join-Path $here "backups" }
if ($Label -notmatch "^[A-Za-z0-9_-]*$") { throw "Label may contain only letters, digits, - and _" }

# ---- settings -----------------------------------------------------------------------------------------------------
$cfg = @{}
if (Test-Path $EnvFile) { foreach ($line in Get-Content $EnvFile) { if ($line -match "^\s*([A-Z0-9_]+)=(.*)$") { $cfg[$Matches[1]] = $Matches[2].Trim() } } }
function Get-Setting([string]$name, [string]$default = "") {
  $fromEnv = [Environment]::GetEnvironmentVariable($name)
  if ($fromEnv) { return $fromEnv }
  if ($cfg.ContainsKey($name) -and $cfg[$name]) { return $cfg[$name] }
  return $default
}
$passphrase = Get-Setting "BACKUP_PASSPHRASE"
if (-not $passphrase) { throw "BACKUP_PASSPHRASE is not set (.env.live or environment). Run new-env.ps1; keep a copy of the passphrase in your password manager." }
if (-not $OffsiteDir) { $OffsiteDir = Get-Setting "OFFSITE_DIR" }
$keepDaily = [int](Get-Setting "KEEP_DAILY" "7")
$keepWeekly = [int](Get-Setting "KEEP_WEEKLY" "4")
$keepLabelDays = 30

# ---- tools ----------------------------------------------------------------------------------------------------------
function Find-OpenSsl {
  $c = Get-Command openssl.exe -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  foreach ($p in @("$env:ProgramFiles\Git\usr\bin\openssl.exe", "$env:ProgramFiles\Git\mingw64\bin\openssl.exe", "$env:ProgramFiles\OpenSSL-Win64\bin\openssl.exe", "${env:ProgramFiles(x86)}\Git\usr\bin\openssl.exe")) {
    if (Test-Path $p) { return $p }
  }
  throw "openssl.exe not found. Install Git for Windows (it includes openssl) or run: winget install ShiningLight.OpenSSL.Light"
}
$openssl = Find-OpenSsl
$encOpts = "-aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:KB_BACKUP_PASSPHRASE"

if ($Container) { $id = $Container }
else { $id = (& docker ps -q --filter "label=com.docker.compose.project=kroybela-live" --filter "label=com.docker.compose.service=db") | Select-Object -First 1 }
if (-not $id) { throw "The kroybela-live database is not running. Start it with start.ps1 (or start.ps1 -Local)." }

function Invoke-Native {
  # Runs a native command; returns @{Code; Out}. Never throws.
  $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  $out = & $args[0] @($args | Select-Object -Skip 1) 2>&1
  $code = $LASTEXITCODE; $ErrorActionPreference = $prev
  return @{ Code = $code; Out = ($out | Out-String).Trim() }
}
function Invoke-Cmd([string]$line) {
  # cmd.exe pipes are binary-safe (PowerShell pipes are not). The line goes through a temp .cmd file to avoid quoting traps.
  $f = Join-Path ([System.IO.Path]::GetTempPath()) ("kb-" + [guid]::NewGuid().ToString("N") + ".cmd")
  [System.IO.File]::WriteAllText($f, "@echo off`r`n$line`r`nexit /b %ERRORLEVEL%`r`n", (New-Object System.Text.ASCIIEncoding))
  try {
    $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
    $out = & cmd.exe /d /c $f 2>&1; $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
  } finally { Remove-Item $f -Force -ErrorAction SilentlyContinue }
  return @{ Code = $code; Out = ($out | Out-String).Trim() }
}
function Invoke-Psql([string]$user, [string]$db, [string]$sql) {
  return (Invoke-Native docker exec $id psql -X -A -t -v ON_ERROR_STOP=1 -U $user -d $db -c $sql)
}

$superUser = (Invoke-Native docker exec $id printenv POSTGRES_USER).Out
$dbName = (Invoke-Native docker exec $id printenv POSTGRES_DB).Out
if (-not $superUser -or -not $dbName) { throw "Cannot read POSTGRES_USER/POSTGRES_DB from the container $id." }
$hasBackupRole = ((Invoke-Psql $superUser $dbName "select 1 from pg_roles where rolname = 'kb_backup'").Out -eq "1")
$dumpUser = if ($hasBackupRole) { "kb_backup" } else { $superUser }
if (-not $hasBackupRole) { Write-Warning "Role kb_backup not found: dumping as the superuser. Run apply-db-roles.ps1 (least privilege)." }

$countSql = "SELECT format('%s.%s', table_schema, table_name) || E'\t' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text FROM information_schema.tables WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema') ORDER BY 1"
function Get-Counts([string]$user, [string]$db) {
  $r = Invoke-Psql $user $db $countSql
  if ($r.Code -ne 0) { throw "row count query failed: $($r.Out)" }
  $map = [ordered]@{}
  foreach ($l in ($r.Out -split "`n")) { $l = $l.Trim(); if ($l) { $p = $l -split "`t"; $map[$p[0]] = [long]$p[1] } }
  return $map
}

function Get-DecryptPrefix([string]$encFile) { return "`"$openssl`" enc -d $encOpts -in `"$encFile`"" }

# Cheap archive check (always): decrypts and lets pg_restore read the table of contents. Catches a wrong passphrase and a
# truncated dump (pg_dump failing in the middle of the pipe).
function Test-Archive([string]$encFile) {
  $env:KB_BACKUP_PASSPHRASE = $passphrase
  try { $r = Invoke-Cmd ((Get-DecryptPrefix $encFile) + " | docker exec -i $id pg_restore --list") }
  finally { Remove-Item Env:KB_BACKUP_PASSPHRASE -ErrorAction SilentlyContinue }
  return ($r.Code -eq 0 -and $r.Out -match "_prisma_migrations")
}

# Full restore check: restore into a throwaway database and compare row counts with $lo/$hi (per table).
function Test-Restore([string]$encFile, $lo, $hi) {
  $tmpDb = "kb_restore_check_" + (Get-Date).ToUniversalTime().ToString("yyyyMMddHHmmss")
  Write-Host "Restore check into throwaway database $tmpDb ..."
  $r = Invoke-Psql $superUser "postgres" "CREATE DATABASE $tmpDb WITH TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'"
  if ($r.Code -ne 0) { Write-Warning "cannot create the throwaway database: $($r.Out)"; return $false }
  $ok = $false
  try {
    $env:KB_BACKUP_PASSPHRASE = $passphrase
    $r = Invoke-Cmd ((Get-DecryptPrefix $encFile) + " | docker exec -i $id pg_restore -U $superUser -d $tmpDb --no-owner --no-privileges --exit-on-error --single-transaction")
    Remove-Item Env:KB_BACKUP_PASSPHRASE -ErrorAction SilentlyContinue
    if ($r.Code -ne 0) { Write-Warning "restore failed (wrong passphrase, damaged file or incompatible archive): $($r.Out)"; return $false }
    $restored = Get-Counts $superUser $tmpDb
    $bad = 0
    foreach ($t in $lo.Keys) {
      if (-not $restored.Contains($t)) { Write-Warning "table $t is missing in the restored copy"; $bad++; continue }
      $min = [Math]::Min($lo[$t], $hi[$t]); $max = [Math]::Max($lo[$t], $hi[$t])
      if ($restored[$t] -lt $min -or $restored[$t] -gt $max) { Write-Warning "table $t has $($restored[$t]) rows after restore, expected $min..$max"; $bad++ }
    }
    if ($bad -eq 0) { Write-Host "Restore check OK: $($lo.Count) tables restored and their row counts match."; $ok = $true }
  } finally {
    Remove-Item Env:KB_BACKUP_PASSPHRASE -ErrorAction SilentlyContinue
    [void](Invoke-Psql $superUser "postgres" "DROP DATABASE IF EXISTS $tmpDb WITH (FORCE)")
  }
  return $ok
}

# ---- retention (applies to a folder) -----------------------------------------------------------------------------------
function Invoke-Retention([string]$dir) {
  if (-not (Test-Path $dir)) { return }
  $items = @()
  foreach ($f in Get-ChildItem -Path $dir -Filter "kroybela-*.dump.enc" -File) {
    if ($f.Name -match "^kroybela-(\d{8}T\d{6}Z)(?:-(.+))?\.dump\.enc$") {
      $t = [datetime]::ParseExact($Matches[1], "yyyyMMdd'T'HHmmss'Z'", [System.Globalization.CultureInfo]::InvariantCulture, [System.Globalization.DateTimeStyles]::AssumeUniversal -bor [System.Globalization.DateTimeStyles]::AdjustToUniversal)
      $items += [pscustomobject]@{ File = $f; Time = $t; Label = $Matches[2] }
    }
  }
  if (-not $items.Count) { return }
  $keep = New-Object System.Collections.Generic.HashSet[string]
  $sorted = @($items | Sort-Object Time -Descending)
  foreach ($g in @($sorted | Group-Object { $_.Time.ToString("yyyyMMdd") } | Select-Object -First $keepDaily)) { [void]$keep.Add($g.Group[0].File.FullName) }
  $cal = [System.Globalization.CultureInfo]::InvariantCulture.Calendar
  foreach ($g in @($sorted | Group-Object { "{0}-{1:00}" -f $_.Time.Year, $cal.GetWeekOfYear($_.Time, [System.Globalization.CalendarWeekRule]::FirstFourDayWeek, [DayOfWeek]::Monday) } | Select-Object -First $keepWeekly)) { [void]$keep.Add($g.Group[0].File.FullName) }
  $cutoff = (Get-Date).ToUniversalTime().AddDays(-$keepLabelDays)
  foreach ($i in $sorted) { if ($i.Label -and $i.Time -gt $cutoff) { [void]$keep.Add($i.File.FullName) } }
  foreach ($i in $sorted) {
    if (-not $keep.Contains($i.File.FullName)) {
      $b = $i.File.FullName -replace "\.dump\.enc$", ""
      Write-Host "retention: deleting $($i.File.Name)"
      Remove-Item "$b.dump.enc", "$b.dump.enc.sha256", "$b.manifest.tsv" -Force -ErrorAction SilentlyContinue
    }
  }
}

# ---- drill only -------------------------------------------------------------------------------------------------------
if ($DrillFile) {
  if (-not (Test-Path $DrillFile)) { throw "No such file: $DrillFile" }
  $DrillFile = (Resolve-Path $DrillFile).Path
  $sha = "$DrillFile.sha256"
  if (Test-Path $sha) {
    $want = ((Get-Content $sha -TotalCount 1) -split "\s+")[0]
    if ($want -ne (Get-FileHash -Algorithm SHA256 $DrillFile).Hash.ToLower()) { Write-Host "DRILL FAILED: checksum mismatch, the file is damaged."; exit 2 }
    Write-Host "Checksum OK."
  } else { Write-Warning "No .sha256 next to the file: integrity not verified." }
  if (-not (Test-Archive $DrillFile)) { Write-Host "DRILL FAILED: cannot decrypt/read the archive (wrong BACKUP_PASSPHRASE or damaged file)."; exit 2 }
  $manifest = $DrillFile -replace "\.dump\.enc$", ".manifest.tsv"
  $lo = [ordered]@{}; $hi = [ordered]@{}
  if (Test-Path $manifest) {
    foreach ($l in Get-Content $manifest) { $p = $l -split "`t"; if ($p.Count -ge 2) { $lo[$p[0]] = [long]$p[1]; $hi[$p[0]] = [long]$(if ($p.Count -ge 3) { $p[2] } else { $p[1] }) } }
  } else { Write-Host "DRILL FAILED: no manifest next to the file."; exit 2 }
  if (Test-Restore $DrillFile $lo $hi) { Write-Host "DRILL PASSED"; exit 0 } else { Write-Host "DRILL FAILED"; exit 2 }
}

# ---- backup -----------------------------------------------------------------------------------------------------------
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$stamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd'T'HHmmss'Z'")
$base = Join-Path $BackupDir ("kroybela-$stamp" + $(if ($Label) { "-$Label" } else { "" }))
$enc = "$base.dump.enc"; $part = "$enc.part"
$before = Get-Counts $dumpUser $dbName
Write-Host "Backing up database $dbName (as $dumpUser) -> $enc"
$env:KB_BACKUP_PASSPHRASE = $passphrase
try {
  $r = Invoke-Cmd "docker exec -i $id pg_dump -U $dumpUser -d $dbName --format=custom --compress=6 --no-owner --no-privileges --quote-all-identifiers | `"$openssl`" enc $encOpts -out `"$part`""
} finally { Remove-Item Env:KB_BACKUP_PASSPHRASE -ErrorAction SilentlyContinue }
if ($r.Code -ne 0 -or -not (Test-Path $part) -or (Get-Item $part).Length -lt 1024) {
  Remove-Item $part -Force -ErrorAction SilentlyContinue
  throw "backup failed (exit $($r.Code)): $($r.Out)"
}
Move-Item $part $enc -Force
$after = Get-Counts $dumpUser $dbName
$manifestLines = foreach ($k in $before.Keys) { "$k`t$($before[$k])`t$($after[$k])" }
[System.IO.File]::WriteAllLines("$base.manifest.tsv", [string[]]$manifestLines, (New-Object System.Text.UTF8Encoding($false)))
$hash = (Get-FileHash -Algorithm SHA256 $enc).Hash.ToLower()
[System.IO.File]::WriteAllText("$enc.sha256", "$hash  $(Split-Path $enc -Leaf)`n", (New-Object System.Text.UTF8Encoding($false)))
Write-Host ("Encrypted backup written: {0:N0} bytes, {1} tables." -f (Get-Item $enc).Length, $before.Count)

$exitCode = 0
if (-not (Test-Archive $enc)) { Write-Warning "ARCHIVE CHECK FAILED: $enc cannot be read back. Do not rely on it."; $exitCode = 2 }
elseif (-not $SkipRestoreCheck) {
  $hiMap = [ordered]@{}; foreach ($k in $before.Keys) { $hiMap[$k] = $(if ($after.Contains($k)) { $after[$k] } else { $before[$k] }) }
  if (-not (Test-Restore $enc $before $hiMap)) { Write-Warning "RESTORE CHECK FAILED: do not rely on $enc."; $exitCode = 2 }
} else { Write-Warning "Restore check skipped." }

Invoke-Retention $BackupDir

if ($OffsiteDir) {
  try {
    New-Item -ItemType Directory -Force -Path $OffsiteDir | Out-Null
    foreach ($ext in @(".dump.enc", ".dump.enc.sha256", ".manifest.tsv")) {
      $src = "$base$ext"; $dst = Join-Path $OffsiteDir (Split-Path $src -Leaf)
      Copy-Item $src "$dst.part" -Force; Move-Item "$dst.part" $dst -Force
    }
    $copy = Join-Path $OffsiteDir (Split-Path $enc -Leaf)
    if ((Get-FileHash -Algorithm SHA256 $copy).Hash.ToLower() -ne $hash) { throw "checksum differs after the copy" }
    Write-Host "Offsite copy OK: $OffsiteDir"
    Invoke-Retention $OffsiteDir
  } catch {
    Write-Warning "OFFSITE COPY FAILED ($OffsiteDir): $($_.Exception.Message). The local backup is kept."
    if ($exitCode -eq 0) { $exitCode = 3 }
  }
} else {
  Write-Warning "No OFFSITE_DIR configured: the only copy is on this PC. See DEPLOY_LOCAL_TUNNEL.md (Backups) to connect a second drive or a synced folder."
}
Write-Host "Backups folder: $BackupDir"
exit $exitCode
