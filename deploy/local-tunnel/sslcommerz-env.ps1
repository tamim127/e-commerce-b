<#
.SYNOPSIS
  Copies the SSLCommerz SANDBOX credentials from backend\.env into deploy\local-tunnel\.env.live (never printed).

.DESCRIPTION
  Reads SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD from backend\.env (or -Source) with Node's
  process.loadEnvFile and writes them double-quoted into .env.live, replacing older values. Also records
  SSLCOMMERZ_SANDBOX=true and SSLCOMMERZ_ALLOW_LIVE=false for the reader (the compose file hard-codes both, so live
  mode stays impossible whatever this file says). Refuses SSLCOMMERZ_SANDBOX=false in the source.
  Then apply with:  start.ps1   (or only the API: docker compose ... up -d --no-deps api; see DEPLOY_LOCAL_TUNNEL.md)
  To remove: -Remove (deletes the two credential lines; SSLCommerz then shows NOT_CONFIGURED after the API restart).
#>
param([string]$Source = (Join-Path $PSScriptRoot "..\..\backend\.env"), [switch]$Remove)
$ErrorActionPreference = "Stop"
$target = Join-Path $PSScriptRoot ".env.live"
if (-not (Test-Path $target)) { throw "Missing $target. Run new-env.ps1 first." }
if (-not $Remove -and -not (Test-Path $Source)) { throw "Missing $Source" }

$js = @'
const fs = require("fs");
const [source, target, remove] = process.argv.slice(2);
const keys = ["SSLCOMMERZ_STORE_ID", "SSLCOMMERZ_STORE_PASSWORD", "SSLCOMMERZ_SANDBOX", "SSLCOMMERZ_ALLOW_LIVE"];
let add = [];
if (remove !== "1") {
  for (const k of keys) delete process.env[k];
  process.loadEnvFile(source);
  const id = (process.env.SSLCOMMERZ_STORE_ID || "").trim();
  const pw = process.env.SSLCOMMERZ_STORE_PASSWORD || "";
  if (!id || !pw) { console.error("SSLCOMMERZ_STORE_ID / SSLCOMMERZ_STORE_PASSWORD missing in source"); process.exit(1); }
  if ((process.env.SSLCOMMERZ_SANDBOX || "true").toLowerCase() === "false") { console.error("Source has SSLCOMMERZ_SANDBOX=false: refusing (live credentials?)"); process.exit(1); }
  for (const v of [id, pw]) if (/["$\\\r\n`]/.test(v)) { console.error("A credential contains a character that needs escaping; edit .env.live by hand"); process.exit(1); }
  add = [`SSLCOMMERZ_STORE_ID="${id}"`, `SSLCOMMERZ_STORE_PASSWORD="${pw}"`, "SSLCOMMERZ_SANDBOX=true", "SSLCOMMERZ_ALLOW_LIVE=false"];
}
const kept = fs.readFileSync(target, "utf8").split(/\r?\n/).filter((l) => l !== "" && !keys.some((k) => l.startsWith(k + "=")));
fs.writeFileSync(target, [...kept, ...add].join("\n") + "\n"); // in place: keeps the owner-only ACL
console.log(remove === "1" ? "SSLCommerz credentials removed from .env.live" : "SSLCommerz sandbox credentials written to .env.live (values not shown)");
'@
$prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
$tmpJs = Join-Path $env:TEMP ("kb-sslcz-" + [guid]::NewGuid().ToString("N") + ".cjs")
[System.IO.File]::WriteAllText($tmpJs, $js)
try { & node $tmpJs $Source $target $(if ($Remove) { "1" } else { "0" }) } finally { Remove-Item $tmpJs -Force -ErrorAction SilentlyContinue }
$code = $LASTEXITCODE; $ErrorActionPreference = $prev
if ($code -ne 0) { throw "failed (exit $code)" }
Write-Host "Apply: powershell -ExecutionPolicy Bypass -File `"$PSScriptRoot\start.ps1`" (keeps the tunnel and its URL)"
