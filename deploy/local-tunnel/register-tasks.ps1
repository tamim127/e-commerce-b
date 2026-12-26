<#
.SYNOPSIS
  Registers two Windows scheduled tasks for the live stack: a daily encrypted backup and an autostart after sign-in.

.DESCRIPTION
  KroyBela Backup Daily : every day at -BackupTime (default 02:30 local time) runs backup.ps1 (encrypted dump, restore
                          check, retention, offsite copy). StartWhenAvailable: a missed run happens when the PC is back.
  KroyBela Autostart    : at sign-in of the current user, after a 2 minute delay (Docker Desktop needs time), runs
                          autostart.ps1 -> start.ps1. Retries on failure (3 x every 5 minutes).
  Both run as the current user with HIGHEST privileges (needed for Docker named pipes on some setups) and only while that user is
  signed in (Docker Desktop itself runs per user). Re-running replaces the tasks (safe). Run from an ELEVATED PowerShell
  (right click > Run as administrator) because registering a highest-privilege task needs it.

  Also needed once, by hand (cannot be scripted safely):
    - Docker Desktop > Settings > General > "Start Docker Desktop when you sign in" = ON.
    - Windows sign-in must happen after a reboot: either turn on automatic sign-in (netplwiz; weigh the risk on a shared PC)
      or sign in yourself after every restart. Windows Update restarts: set Active hours, and keep the PC plugged in.
    - Power & sleep: never sleep when plugged in (the audit's "Keep the PC awake" section in DEPLOY_LOCAL_TUNNEL.md).

.PARAMETER BackupTime
  Local time of the daily backup, HH:mm.
.PARAMETER Remove
  Delete both tasks.
.PARAMETER DryRun
  Build everything and print it, register nothing.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\register-tasks.ps1
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\register-tasks.ps1 -Remove
#>
[CmdletBinding()]
param([string]$BackupTime = "02:30", [switch]$Remove, [switch]$DryRun)
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$names = @("KroyBela Backup Daily", "KroyBela Autostart")
if ($BackupTime -notmatch "^([01]\d|2[0-3]):[0-5]\d$") { throw "BackupTime must be HH:mm (24 h), e.g. 02:30" }

if ($Remove) {
  foreach ($n in $names) { if (Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName $n -Confirm:$false; Write-Host "Removed: $n" } }
  return
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin -and -not $DryRun) { throw "Run this script from an elevated PowerShell (Run as administrator)." }

$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Highest
$ps = "powershell.exe"

$backupAction = New-ScheduledTaskAction -Execute $ps -Argument ('-NoProfile -ExecutionPolicy Bypass -File "{0}"' -f (Join-Path $here "backup.ps1")) -WorkingDirectory $here
$backupTrigger = New-ScheduledTaskTrigger -Daily -At $BackupTime
$backupSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew

$startAction = New-ScheduledTaskAction -Execute $ps -Argument ('-NoProfile -ExecutionPolicy Bypass -File "{0}"' -f (Join-Path $here "autostart.ps1")) -WorkingDirectory $here
$startTrigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$startTrigger.Delay = "PT2M"
$startSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 5) -MultipleInstances IgnoreNew

if ($DryRun) {
  Write-Host "DRY RUN (nothing registered). As user $user, highest privileges, interactive:"
  Write-Host "  $($names[0]): daily at $BackupTime -> $ps $($backupAction.Arguments)"
  Write-Host "  $($names[1]): at logon (delay $($startTrigger.Delay)) -> $ps $($startAction.Arguments)"
  return
}
Register-ScheduledTask -TaskName $names[0] -Action $backupAction -Trigger $backupTrigger -Settings $backupSettings -Principal $principal -Description "KroyBela: daily encrypted database backup (backup.ps1)" -Force | Out-Null
Register-ScheduledTask -TaskName $names[1] -Action $startAction -Trigger $startTrigger -Settings $startSettings -Principal $principal -Description "KroyBela: start the live stack after sign-in (autostart.ps1 -> start.ps1)" -Force | Out-Null
Write-Host "Registered: $($names -join ', ')"
Write-Host "Check: Get-ScheduledTask -TaskName 'KroyBela*' | Get-ScheduledTaskInfo   (LastTaskResult 0 = ok)"
Write-Host "Test now (starts a backup): Start-ScheduledTask -TaskName '$($names[0])'"
