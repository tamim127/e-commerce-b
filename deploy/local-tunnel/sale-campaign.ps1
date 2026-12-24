<#
.SYNOPSIS
  Store-wide sale on the LIVE stack: DRY RUN by default (lists every product with old -> new price, writes nothing).
  Add -Apply to create/update the campaign.

.DESCRIPTION
  Runs backend/scripts/create-sale-campaign.mjs in a one-off container of the live api service (same database role kb_app
  and the same storefront revalidation settings as the running API). The script folder is mounted read-only, so this works
  with the api image that is already running (no rebuild). See the header of create-sale-campaign.mjs for the rules:
  FLASH_SALE campaign, one transaction, idempotent by name, refuses an overlapping flash sale, never changes base prices.
  With -Apply the storefront cache is revalidated about 35 s after the write (the API read cache expires first).

  Take a backup first:  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\backup.ps1 -Label before-sale

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\sale-campaign.ps1 -Ends "2026-12-31 23:59"
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\sale-campaign.ps1 -Ends "2026-12-31 23:59" -Apply
#>
[CmdletBinding()]
param(
  [string]$Name = "নিউ ইয়ার মেগা সেল",
  [int]$Percent = 30,
  # "now" or "YYYY-MM-DD HH:mm" in Asia/Dhaka time.
  [string]$Starts = "now",
  [Parameter(Mandatory = $true)][string]$Ends,
  [string]$Title,
  [string]$Subtitle,
  [switch]$Apply
)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$here = $PSScriptRoot
$scripts = (Resolve-Path (Join-Path $here "..\..\backend\scripts")).Path
$a = @("compose", "-p", "kroybela-live", "-f", (Join-Path $here "compose.yml"), "--env-file", (Join-Path $here ".env.live"))
$url = Join-Path $here ".env.live.url"
if (Test-Path $url) { $a += @("--env-file", $url) }
$a += @("run", "--rm", "--no-deps", "-T", "-v", "${scripts}:/app/sale-scripts:ro", "api",
  "node", "/app/sale-scripts/create-sale-campaign.mjs", "--name", $Name, "--percent", "$Percent", "--starts", $Starts, "--ends", $Ends)
if ($Title) { $a += @("--title", $Title) }
if ($Subtitle) { $a += @("--subtitle", $Subtitle) }
if ($Apply) { $a += "--apply" }
$ErrorActionPreference = "Continue"
& docker @a
$code = $LASTEXITCODE
$ErrorActionPreference = "Stop"
if ($code -eq 1) { throw "refused or failed (exit 1): nothing was written" }
if ($code -ne 0) { throw "failed (exit $code)" }
