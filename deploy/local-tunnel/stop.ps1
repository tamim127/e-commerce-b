<#
.SYNOPSIS
  Stops the KroyBela live demo (compose project kroybela-live only). Data is kept.

.DESCRIPTION
  Stops and removes the containers of this project (tunnel included), so the site is offline at once.
  The database and uploaded images stay in the volumes kroybela-live_pgdata / kroybela-live_uploads.
  Nothing else on this PC is touched. The next start.ps1 gets a NEW trycloudflare URL.

.PARAMETER TunnelOnly
  Take the site offline (stop only the tunnel containers, quick and named) but keep the stack running for use on this PC.
#>
[CmdletBinding()]
param([switch]$TunnelOnly)
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$composeArgs = @("compose", "-p", "kroybela-live", "-f", (Join-Path $here "compose.yml"), "--env-file", (Join-Path $here ".env.live"), "--profile", "tunnel", "--profile", "named")
$url = Join-Path $here ".env.live.url"
if (Test-Path $url) { $composeArgs += @("--env-file", $url) }

$ErrorActionPreference = "Continue"
if ($TunnelOnly) { & docker @composeArgs stop cloudflared cloudflared-named; & docker @composeArgs rm -f cloudflared cloudflared-named }
else { & docker @composeArgs down }
$code = $LASTEXITCODE
$ErrorActionPreference = "Stop"
if ($code -ne 0) { throw "docker compose failed (exit $code)" }
if ($TunnelOnly) { Write-Host "Tunnel stopped: the site is no longer public. Stack still running on this PC." }
else { Write-Host "kroybela-live stopped. Data kept (volumes kroybela-live_pgdata, kroybela-live_uploads)." }
