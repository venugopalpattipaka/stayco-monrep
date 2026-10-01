param([string]$VerificationRoot = 'C:\Temp\stayo-phase3-verify')
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath($VerificationRoot)
if (-not $root.StartsWith('C:\Temp\stayo-phase3-verify', [StringComparison]::OrdinalIgnoreCase)) { throw 'Use the isolated verification copy.' }
if ((Get-Item -LiteralPath $root).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Verification root must be a regular directory.' }
foreach ($forbidden in @('.env.local', '.env.production', '.firebaserc')) {
  if (Test-Path -LiteralPath (Join-Path $root $forbidden)) { throw "Unexpected environment configuration: $forbidden" }
}
$source = Split-Path $PSScriptRoot -Parent
$node = Join-Path $root '.runtime\node.exe'
foreach ($bin in @('node_modules\.bin', 'functions\node_modules\.bin')) {
  # pnpm's generated command shims contain absolute NODE_PATH strings; relocate them.
  foreach ($shim in Get-ChildItem -LiteralPath (Join-Path $root $bin) -File) {
    if ($shim.Extension -eq '.exe') { continue }
    $text = [IO.File]::ReadAllText($shim.FullName)
    $relocated = $text.Replace($source, $root).Replace($source.Replace('\', '/'), $root.Replace('\', '/'))
    if ($text -ne $relocated) { [IO.File]::WriteAllText($shim.FullName, $relocated) }
  }
  Copy-Item -LiteralPath $node -Destination (Join-Path $root "$bin\node.exe") -Force
}
$reportRoot = Join-Path $root ('verification-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
[void](New-Item -ItemType Directory -Path $reportRoot)
$results = [Collections.Generic.List[object]]::new()
function Invoke-Check([string]$Name, [string]$Executable, [string[]]$Arguments) {
  Write-Output "Running $Name"
  & $Executable @Arguments 2>&1 | Tee-Object -FilePath (Join-Path $reportRoot "$Name.log")
  $code = $LASTEXITCODE
  $results.Add(@{ check = $Name; executable = $Executable; arguments = $Arguments; exitCode = $code })
  Write-Output "$Name exit code: $code"
}
Push-Location $root
try {
  Invoke-Check 'runtime' $node @('--version')
  Invoke-Check 'functions-typecheck' $node @('functions/node_modules/typescript/bin/tsc', '--project', 'functions/tsconfig.json', '--noEmit')
  Invoke-Check 'functions-build' 'C:\Program Files\nodejs\npm.cmd' @('--prefix', 'functions', 'run', 'build')
  Invoke-Check 'inventory-tests' $node @('node_modules/vitest/vitest.mjs', 'run', 'functions/tests/inventoryVerification.test.ts')
  Invoke-Check 'vitest' $node @('node_modules/vitest/vitest.mjs', 'run')
  Invoke-Check 'backend-tests' $node @('--test', 'functions/tests/email.test.mjs', 'functions/tests/workflowEmails.test.mjs', 'functions/tests/adminWorkspace.test.mjs')
  Invoke-Check 'frontend-typecheck' $node @('node_modules/typescript/bin/tsc', '--noEmit')
  Invoke-Check 'frontend-build' $node @('node_modules/vite/bin/vite.js', 'build')
  Invoke-Check 'portable-java' (Join-Path $root '.runtime\jdk21\bin\java.exe') @('-version')
} finally {
  $results | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $reportRoot 'results.json')
  Pop-Location
  Write-Output "Verification logs: $reportRoot"
}
