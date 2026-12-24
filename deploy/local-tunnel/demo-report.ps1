<#
.SYNOPSIS
  DRY RUN: lists the demo accounts, demo products and demo coupons that are still in the live database. Deletes nothing.

.DESCRIPTION
  Runs backend/scripts/demo-data-report.mjs in a one-off container of the live project, with the read-only-by-design
  connection (kb_app, default_transaction_read_only=on). Removing demo data is the owner's decision: use the steps the
  report prints (admin panel: archive products with order history, suspend accounts) after a backup.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\demo-report.ps1
#>
[CmdletBinding()]
param([switch]$Json)
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$a = @("compose", "-p", "kroybela-live", "-f", (Join-Path $here "compose.yml"), "--env-file", (Join-Path $here ".env.live"))
$url = Join-Path $here ".env.live.url"
if (Test-Path $url) { $a += @("--env-file", $url) }
$a += @("run", "--rm", "--no-deps", "bootstrap", "node", "scripts/demo-data-report.mjs", "--data-dir", "/src/data")
if ($Json) { $a += "--json" }
$ErrorActionPreference = "Continue"
& docker @a
$code = $LASTEXITCODE
$ErrorActionPreference = "Stop"
if ($code -ne 0) { throw "report failed (exit $code)" }
