<#
.SYNOPSIS
  Backs up the live demo database with deploy/backup.sh (pg_dump custom format + checksum + row-count manifest).

.DESCRIPTION
  Runs inside the running db container of project kroybela-live (local socket, no password on the command line).
  Output: deploy\local-tunnel\backups\kroybela-<UTC time>[-label].dump (+ .sha256, .manifest.tsv). Keeps at least
  7 dumps and deletes ones older than 14 days. Copy the folder somewhere else (USB disk, cloud drive) now and then.
  Uploaded product images live in the volume kroybela-live_uploads; see DEPLOY_LOCAL_TUNNEL.md for copying them.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\backup.ps1 before-update
#>
param([string]$Label = "")
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$id = (& docker ps -q --filter "label=com.docker.compose.project=kroybela-live" --filter "label=com.docker.compose.service=db") | Select-Object -First 1
if (-not $id) { throw "The kroybela-live database is not running. Start it with start.ps1 (or start.ps1 -Local)." }
$ErrorActionPreference = "Continue"
& docker exec -e BACKUP_DIR=/backups $id sh -c 'DATABASE_URL="postgresql://$POSTGRES_USER@/$POSTGRES_DB?host=/var/run/postgresql" sh /opt/kb/backup.sh "$0"' $Label
$code = $LASTEXITCODE
$ErrorActionPreference = "Stop"
if ($code -ne 0) { throw "backup failed (exit $code)" }
Write-Host "Backups folder: $(Join-Path $here 'backups')"
