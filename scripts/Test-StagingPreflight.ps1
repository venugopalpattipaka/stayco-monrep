param(
  [Parameter(Mandatory = $true)][string]$ProjectId,
  [Parameter(Mandatory = $true)][string]$WebEnvPath,
  [Parameter(Mandatory = $true)][string]$FunctionsEnvPath
)
$ErrorActionPreference = 'Stop'
if ($ProjectId -eq 'stayoweb' -or $ProjectId -notmatch '^[a-z][a-z0-9-]{4,28}[a-z0-9]$') {
  throw 'A dedicated, explicitly confirmed non-production project ID is required.'
}
function Read-Configuration([string]$Path) {
  if (!(Test-Path -LiteralPath $Path -PathType Leaf)) { throw 'A required staging configuration file is missing.' }
  $values = @{}
  foreach ($line in Get-Content -LiteralPath $Path) {
    if ($line -match '^\s*(#.*)?$') { continue }
    if ($line -notmatch '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') { throw 'Unsupported configuration syntax; values were not printed.' }
    $name = $Matches[1]
    $value = $Matches[2]
    if ($values.ContainsKey($name)) { throw "Duplicate configuration key: $name" }
    if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) { $value = $value.Substring(1, $value.Length - 2) }
    $values[$name] = $value
  }
  return $values
}
$web = Read-Configuration $WebEnvPath
$backend = Read-Configuration $FunctionsEnvPath
foreach ($name in @('VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_APP_ID', 'VITE_FIREBASE_STORAGE_BUCKET', 'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_PUBLIC_SITE_URL')) {
  if ([string]::IsNullOrWhiteSpace($web[$name])) { throw "Missing web configuration key: $name" }
  $override = [Environment]::GetEnvironmentVariable($name)
  if ($override -and $override -ne $web[$name]) { throw "Conflicting process override for $name; staging build refused." }
}
if ($web['VITE_FIREBASE_PROJECT_ID'] -ne $ProjectId -or $web['VITE_FIREBASE_AUTH_DOMAIN'] -ne "$ProjectId.firebaseapp.com") { throw 'Frontend project or Auth domain does not match the staging target.' }
if ($web['VITE_FIREBASE_STORAGE_BUCKET'] -notin @("$ProjectId.appspot.com", "$ProjectId.firebasestorage.app")) { throw 'Storage bucket does not match the staging target.' }
if ($web['VITE_PUBLIC_SITE_URL'].TrimEnd('/') -ne "https://$ProjectId.web.app") { throw 'Frontend URL must be the dedicated staging Hosting site.' }
if ($web['VITE_USE_FIREBASE_EMULATORS'] -eq 'true') { throw 'Hosted staging must not use local emulators.' }
if ($web.Keys | Where-Object { ($_ -match 'SECRET|PRIVATE|BREVO') -or (($_ -match 'RAZORPAY') -and $_ -ne 'VITE_RAZORPAY_KEY_ID') -or (($_ -notmatch '^VITE_') -and $_ -match 'KEY|TOKEN|PASSWORD') }) { throw 'Payment or server secrets must not be included in the frontend configuration.' }
foreach ($name in @('RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET')) {
  if ([string]::IsNullOrWhiteSpace($backend[$name])) { throw "Missing backend configuration key: $name" }
  $override = [Environment]::GetEnvironmentVariable($name)
  if ($override -and $override -ne $backend[$name]) { throw "Conflicting process override for $name; staging check refused." }
}
if ($backend['RAZORPAY_KEY_ID'] -notmatch '^rzp_test_[A-Za-z0-9]+$') { throw 'Only Razorpay test-mode credentials are permitted.' }
if ($backend['RAZORPAY_WEBHOOK_SECRET'].Length -lt 16) { throw 'Use a dedicated staging webhook secret of at least 16 characters.' }
Write-Output 'LOCAL CONFIGURATION CHECK PASSED. No secret values were printed.'
Write-Output 'This does not verify cloud project ownership, database, billing, deployed secrets, webhook registration or provider authentication.'
Write-Output 'Deploy only from a clean staging copy with explicit --project; never reuse production dist or ambient .env files.'
