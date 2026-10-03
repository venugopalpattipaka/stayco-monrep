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
if ($backend.ContainsKey('RAZORPAY_KEY_ID') -or $backend.ContainsKey('RAZORPAY_KEY_SECRET') -or $backend.ContainsKey('RAZORPAY_WEBHOOK_SECRET')) {
  throw 'Razorpay secrets must not be stored in the staging dotenv; bind the dedicated staging Secret Manager secrets at deploy time.'
}
if ($backend['APP_BASE_URL'].TrimEnd('/') -ne "https://$ProjectId.web.app") { throw 'Backend APP_BASE_URL must match the dedicated staging Hosting site.' }
if ($backend['EMAIL_DELIVERY_DISABLED'] -ne 'true') { throw 'Staging email delivery must remain disabled.' }
if ($backend['SUPER_ADMIN_EMAIL'] -notmatch '@example\.invalid$') { throw 'Staging bootstrap identity must use a synthetic example.invalid address.' }
Write-Output 'LOCAL CONFIGURATION CHECK PASSED. No secret values were printed.'
Write-Output 'Razorpay credentials must be supplied only by the dedicated staging Secret Manager bindings.'
Write-Output 'This does not verify cloud project ownership, database, billing, deployed secrets, webhook registration or provider authentication.'
Write-Output 'Deploy only from a clean staging copy with explicit --project; never reuse production dist or ambient .env files.'
