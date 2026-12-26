<#
.SYNOPSIS
  Starts the KroyBela live stack after Windows sign-in: waits until Docker is ready, then runs start.ps1. Used by the
  scheduled task created with register-tasks.ps1 (it can also be run by hand).

.DESCRIPTION
  Docker Desktop needs a minute or two after sign-in before "docker info" works. This script waits (up to -WaitMinutes),
  runs start.ps1 (retries up to 3 times) and writes a log to deploy\local-tunnel\logs\autostart.log (no secrets).
  start.ps1 is idempotent: if the stack is already running it only checks health and the public URL.
#>
[CmdletBinding()]
param([int]$WaitMinutes = 10, [int]$Attempts = 3)
$ErrorActionPreference = "Continue"
$here = $PSScriptRoot
$logDir = Join-Path $here "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir "autostart.log"
function Write-Log([string]$m) { Add-Content -Path $log -Value ("{0:u} {1}" -f (Get-Date), $m) -Encoding UTF8 }
if ((Test-Path $log) -and ((Get-Item $log).Length -gt 1MB)) { Move-Item $log "$log.old" -Force }

Write-Log "autostart: waiting for Docker (up to $WaitMinutes min)"
$deadline = (Get-Date).AddMinutes($WaitMinutes)
$ready = $false
while ((Get-Date) -lt $deadline) {
  & docker info --format "{{.ServerVersion}}" *> $null
  if ($LASTEXITCODE -eq 0) { $ready = $true; break }
  Start-Sleep -Seconds 10
}
if (-not $ready) { Write-Log "autostart: Docker did not become ready. Is 'Start Docker Desktop when you sign in' on?"; exit 1 }
for ($i = 1; $i -le $Attempts; $i++) {
  Write-Log "autostart: start.ps1 attempt $i"
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $here "start.ps1") *>> $log
  if ($LASTEXITCODE -eq 0) { Write-Log "autostart: stack is up"; exit 0 }
  Write-Log "autostart: start.ps1 failed (exit $LASTEXITCODE), retry in 60 s"
  Start-Sleep -Seconds 60
}
Write-Log "autostart: giving up after $Attempts attempts"
exit 1
