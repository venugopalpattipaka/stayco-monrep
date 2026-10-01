param([string]$VerificationRoot = 'C:\Temp\stayo-phase3-verify')
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath($VerificationRoot)
if ($root -ne 'C:\Temp\stayo-phase3-verify') { throw 'Only the isolated verification root is permitted.' }
$node = Join-Path $root '.runtime\node.exe'
$report = Join-Path $root ('remediation-checks-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $report | Out-Null
$env:GCLOUD_PROJECT = 'demo-stayo-rules-test'
$env:APP_BASE_URL = 'https://stayo-staging.web.app'
$env:EMAIL_DELIVERY_DISABLED = 'true'
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:18088'
$env:STAYCO_STAGING_CONFIG_DIR = Join-Path $root '.verification-staging'
$results = @()
function Invoke-Verification([string]$Name, [string[]]$Arguments) {
  Write-Output "Running $Name"
  & $node @Arguments 2>&1 | Tee-Object -FilePath (Join-Path $report "$Name.log")
  $code = $LASTEXITCODE
  $script:results += @{ check = $Name; executable = $node; arguments = $Arguments; exitCode = $code }
  if ($code -ne 0) { throw "Verification failed: $Name (exit $code)" }
}
Push-Location $root
try {
  Invoke-Verification 'functions-typecheck' @('functions/node_modules/typescript/bin/tsc','--project','functions/tsconfig.json','--noEmit')
  Invoke-Verification 'functions-build' @('functions/node_modules/typescript/bin/tsc','--project','functions/tsconfig.json')
  Invoke-Verification 'backend-tests' @('--test','functions/tests/email.test.mjs','functions/tests/workflowEmails.test.mjs','functions/tests/adminWorkspace.test.mjs')
  Invoke-Verification 'vitest-full' @('node_modules/vitest/vitest.mjs','run','--maxWorkers=2','--hookTimeout=30000','--testTimeout=15000')
  Invoke-Verification 'inventory-tests' @('node_modules/vitest/vitest.mjs','run','functions/tests/inventoryVerification.test.ts')
  Invoke-Verification 'rules-tests' @('node_modules/vitest/vitest.mjs','run','src/services/firestore.rules.test.ts','--hookTimeout=30000')
  Invoke-Verification 'frontend-typecheck' @('node_modules/typescript/bin/tsc','--noEmit')
  Invoke-Verification 'frontend-build' @('--input-type=module','-e',"import {build} from 'vite'; await build({mode:'staging',envDir:process.env.STAYCO_STAGING_CONFIG_DIR});")
} finally {
  $results | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $report 'results.json')
  Pop-Location
  Write-Output "Verification evidence: $report"
}
