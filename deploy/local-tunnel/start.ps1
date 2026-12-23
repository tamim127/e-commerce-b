<#
.SYNOPSIS
  Starts the KroyBela live demo on this PC and (by default) makes it public through a Cloudflare quick tunnel.

.DESCRIPTION
  1. Checks deploy\local-tunnel\.env.live (run new-env.ps1 first).
  2. Builds the images if they do not exist yet (or with -Build).
  3. Tunnel: with TUNNEL_TOKEN in .env.live, the named tunnel (stable hostname from the Cloudflare dashboard; read
     from cloudflared's ingress log; web image rebuilt once per hostname). Without a token, with -QuickTunnel, or when
     the named tunnel has no resolvable hostname yet: the quick tunnel (random https://<words>.trycloudflare.com).
  4. Writes that URL to .env.live.url (PUBLIC_URL) and starts/updates the stack. The API is recreated only when the
     URL changed (WEB_ORIGIN for the CSRF Origin check, APP_URL, PAYMENT_CALLBACK_BASE_URL). Web, db and redis are
     not restarted for a URL change.
  5. Waits for health and prints the public URL.
  Safe to run again at any time (after a PC restart, after the tunnel restarted, to check the URL).

.PARAMETER Local
  No tunnel: the site is reachable only on this PC at http://127.0.0.1:<LIVE_LOCAL_PORT> (verification mode,
  non-Secure cookies so plain http works). Stops a running cloudflared of this project.
.PARAMETER QuickTunnel
  Use the random trycloudflare.com quick tunnel even when TUNNEL_TOKEN is set (fallback). Stops the named tunnel.
.PARAMETER Build
  Rebuild the images from the current working tree before starting.
.PARAMETER NoBootstrap
  Skip the seed/admin step (normally runs on every start; it is idempotent).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\start.ps1
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\start.ps1 -Build
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\start.ps1 -Local
#>
[CmdletBinding()]
param([switch]$Local, [switch]$QuickTunnel, [switch]$Build, [switch]$NoBootstrap)
$ErrorActionPreference = "Stop"

$here = $PSScriptRoot
$composeFile = Join-Path $here "compose.yml"
$envLive = Join-Path $here ".env.live"
$envUrl = Join-Path $here ".env.live.url"
$project = "kroybela-live"

if (-not (Test-Path $envLive)) { throw "Missing $envLive. Run: powershell -ExecutionPolicy Bypass -File `"$here\new-env.ps1`"" }
$port = "3390"
foreach ($line in Get-Content $envLive) { if ($line -match "^LIVE_LOCAL_PORT=(\d+)$") { $port = $Matches[1] } }
$localUrl = "http://127.0.0.1:$port"

function Invoke-Compose {
  # Plain function on purpose (no param block): an advanced function would bind "-d" to -Debug and run compose attached.
  $Rest = @($args)
  $args2 = @("compose", "-p", $project, "-f", $composeFile, "--env-file", $envLive)
  if (Test-Path $envUrl) { $args2 += @("--env-file", $envUrl) }
  $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  & docker @args2 @Rest
  $code = $LASTEXITCODE; $ErrorActionPreference = $prev
  if ($code -ne 0) { throw "docker compose $($Rest -join ' ') failed (exit $code)" }
}
function Write-UrlFile([string]$url) {
  [System.IO.File]::WriteAllLines($envUrl, [string[]]@("# Written by start.ps1. Current public origin of the live demo.", "PUBLIC_URL=$url"), (New-Object System.Text.UTF8Encoding($false)))
}
function Get-StoredUrl {
  if (Test-Path $envUrl) { foreach ($l in Get-Content $envUrl) { if ($l -match "^PUBLIC_URL=(.+)$") { return $Matches[1].Trim() } } }
  return ""
}
function Get-ContainerId([string]$service) {
  $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  $id = & docker ps -q --filter "label=com.docker.compose.project=$project" --filter "label=com.docker.compose.service=$service"
  $ErrorActionPreference = $prev
  return ($id | Select-Object -First 1)
}
function Wait-Healthy([string]$service, [int]$timeoutSec = 240) {
  $deadline = (Get-Date).AddSeconds($timeoutSec)
  while ((Get-Date) -lt $deadline) {
    $id = Get-ContainerId $service
    if ($id) {
      $s = (& docker inspect -f "{{.State.Health.Status}}" $id) 2>$null
      if ($s -eq "healthy") { return }
    }
    Start-Sleep -Seconds 3
  }
  throw "$service did not become healthy within $timeoutSec s. Logs: docker compose -p $project logs $service"
}

Write-Host "== KroyBela live demo ($project) =="
$prevEAP = $ErrorActionPreference; $ErrorActionPreference = "Continue"
& docker info --format "{{.ServerVersion}}" *> $null
$dockerOk = ($LASTEXITCODE -eq 0); $ErrorActionPreference = $prevEAP
if (-not $dockerOk) { throw "Docker is not running. Start Docker Desktop and try again." }

# Images
$needBuild = $Build
foreach ($img in @("kroybela-live-api:local", "kroybela-live-migrate:local", "kroybela-live-web:local")) {
  $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  & docker image inspect $img *> $null
  if ($LASTEXITCODE -ne 0) { $needBuild = $true }
  $ErrorActionPreference = $prev
}
if ($needBuild) {
  Write-Host "Building images from the working tree (first time: several minutes)..."
  Invoke-Compose build migrate api web
}

function Get-Log([string]$service) {
  $id = Get-ContainerId $service
  if (-not $id) { return "" }
  $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  $log = (& docker logs $id 2>&1 | Out-String)
  $ErrorActionPreference = $prev
  return $log
}
# Named tunnel: hostname(s) + service from the remotely managed ingress config that cloudflared logs
# ("Updated to new configuration config=..."). The token itself never appears in the log (shown as *****).
function Get-NamedIngress {
  $log = Get-Log "cloudflared-named"
  $cfg = [regex]::Matches($log, "Updated to new configuration config=.*")
  if (-not $cfg.Count) { return $null }
  $line = $cfg[$cfg.Count - 1].Value -replace '\\"', '"'
  $hosts = @([regex]::Matches($line, '"hostname"\s*:\s*"([A-Za-z0-9.-]+)"') | ForEach-Object { $_.Groups[1].Value })
  $services = @([regex]::Matches($line, '"service"\s*:\s*"([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
  return @{ Hosts = $hosts; Services = $services }
}
function Test-Resolves([string]$hostName) {
  # Ask public resolvers first: the Windows resolver may still cache an NXDOMAIN from before the hostname existed.
  foreach ($server in @("1.1.1.1", "8.8.8.8")) {
    try {
      $r = Resolve-DnsName -Name $hostName -Server $server -DnsOnly -QuickTimeout -ErrorAction Stop
      if ($r | Where-Object { $_.Type -in @("A", "AAAA", "CNAME") }) { return $true }
    } catch { }
  }
  try { [System.Net.Dns]::GetHostAddresses($hostName) | Out-Null; return $true } catch { return $false }
}

$hasToken = $false
foreach ($line in Get-Content $envLive) { if ($line -match '^TUNNEL_TOKEN=\S{20,}') { $hasToken = $true } }
$mode = if ($Local) { "local" } elseif ($QuickTunnel -or -not $hasToken) { "quick" } else { "named" }

if ($mode -eq "named") {
  $env:COOKIE_SECURE = "true"
  Write-Host "Starting the named Cloudflare tunnel (token from .env.live, not shown)..."
  Invoke-Compose --profile named up -d cloudflared-named
  $ingress = $null
  $deadline = (Get-Date).AddSeconds(60)
  while (-not $ingress -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 3; $ingress = Get-NamedIngress }
  $publicUrl = ""
  if (-not $ingress -or -not $ingress.Hosts.Count) {
    Write-Warning "The named tunnel is connected but has NO public hostname. In the Cloudflare dashboard: Zero Trust > Networks > Tunnels > (your tunnel) > Public Hostname > Add: hostname = your domain, Service = HTTP, URL = web:3000. Falling back to the quick tunnel for now."
  } else {
    $hostName = $ingress.Hosts[0]
    Write-Host ("Tunnel ingress: " + ($ingress.Hosts -join ", ") + " -> " + ($ingress.Services -join ", "))
    if (-not ($ingress.Services -contains "http://web:3000")) { Write-Warning "The hostname's service should be http://web:3000 (HTTP, URL web:3000)." }
    if (Test-Resolves $hostName) { $publicUrl = "https://$hostName" }
    else { Write-Warning "$hostName does not resolve yet (DNS). Falling back to the quick tunnel; run start.ps1 again later." }
  }
  if ($publicUrl) {
    # Canonical/OG/sitemap URLs are baked into the web image: rebuild it once per hostname.
    $buildMarker = Join-Path $here ".env.live.build"
    $built = if (Test-Path $buildMarker) { (Get-Content $buildMarker | Where-Object { $_ -match "^BUILD_SITE_URL=" }) -replace "^BUILD_SITE_URL=", "" } else { "" }
    if ($built -ne $publicUrl) {
      Write-Host "Rebuilding the web image for $publicUrl (canonical/sitemap/robots)..."
      $env:BUILD_SITE_URL = $publicUrl
      Invoke-Compose build web
      [System.IO.File]::WriteAllLines($buildMarker, [string[]]@("BUILD_SITE_URL=$publicUrl"), (New-Object System.Text.UTF8Encoding($false)))
    }
    if (Get-ContainerId "cloudflared") { Write-Host "Stopping the quick tunnel (named tunnel is live)..."; Invoke-Compose --profile tunnel stop cloudflared }
  } else {
    $mode = "quick"
  }
}

if ($mode -eq "local") {
  $publicUrl = $localUrl
  $env:COOKIE_SECURE = "false"
  if (Get-ContainerId "cloudflared") { Write-Host "Stopping the tunnel (local mode)..."; Invoke-Compose --profile tunnel stop cloudflared }
} elseif ($mode -eq "quick") {
  $env:COOKIE_SECURE = "true"
  if ($QuickTunnel -and (Get-ContainerId "cloudflared-named")) { Write-Host "Stopping the named tunnel (-QuickTunnel)..."; Invoke-Compose --profile named stop cloudflared-named }
  Write-Host "Starting the Cloudflare quick tunnel..."
  Invoke-Compose --profile tunnel up -d cloudflared
  $publicUrl = ""
  $deadline = (Get-Date).AddSeconds(90)
  while (-not $publicUrl -and (Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 2
    $id = Get-ContainerId "cloudflared"
    if (-not $id) { continue }
    $prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
    $log = (& docker logs $id 2>&1 | Out-String)
    $ErrorActionPreference = $prev
    $found = [regex]::Matches($log, "https://[a-z0-9-]+\.trycloudflare\.com")
    if ($found.Count) { $publicUrl = $found[$found.Count - 1].Value }
  }
  if (-not $publicUrl) { throw "No trycloudflare URL in the cloudflared log after 90 s. See: docker compose -p $project logs cloudflared" }
}

$old = Get-StoredUrl
if ($old -ne $publicUrl) { Write-Host "Public origin: $publicUrl (was: $(if ($old) { $old } else { 'none' }))" }
Write-UrlFile $publicUrl
$env:PUBLIC_URL = $publicUrl

Write-Host "Starting database, cache, migrations, seed/admin bootstrap, API and web..."
if ($NoBootstrap) {
  Invoke-Compose up -d --no-build --no-deps db redis
  Invoke-Compose up -d --no-build --no-deps api web
} else {
  Invoke-Compose up -d --no-build db redis migrate bootstrap api web
}
Wait-Healthy "api"
Wait-Healthy "web"

# Checks through the local port (and the public URL in tunnel mode).
function Test-Url([string]$url) {
  try { return (Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 30).StatusCode } catch { return $_.Exception.Message }
}
Write-Host ("Local  {0}/            -> {1}" -f $localUrl, (Test-Url "$localUrl/"))
Write-Host ("Local  {0}/api/v1/products -> {1}" -f $localUrl, (Test-Url "$localUrl/api/v1/products?pageSize=1"))
if ($mode -ne "local") {
  $code = ""
  for ($i = 0; $i -lt 15; $i++) { $code = Test-Url "$publicUrl/robots.txt"; if ($code -eq 200) { break }; Start-Sleep -Seconds 4 }
  Write-Host ("Public {0}/robots.txt -> {1}" -f $publicUrl, $code)
}

Write-Host ""
Write-Host "=============================================================="
if ($mode -eq "local") { Write-Host " LOCAL ONLY (no tunnel): $publicUrl" } else { Write-Host " PUBLIC URL: $publicUrl" }
Write-Host " Admin:      $publicUrl/admin   (login in deploy\local-tunnel\.env.live)"
Write-Host " This PC:    $localUrl"
Write-Host " Stop:       powershell -ExecutionPolicy Bypass -File `"$here\stop.ps1`""
Write-Host "=============================================================="
