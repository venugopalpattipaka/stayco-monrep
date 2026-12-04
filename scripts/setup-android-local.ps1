param(
  [switch]$InstallStudio,
  [switch]$ConfigureEnv
)

$ErrorActionPreference = "Continue"

Write-Host "`n=== StayCo Local Android Environment Check ===" -ForegroundColor Cyan

# 1. Check Java JDK
$javaCmd = Get-Command java -ErrorAction SilentlyContinue
if ($javaCmd) {
  $javaVer = (& java -version 2>&1 | Select-Object -First 1)
  Write-Host "[OK] Java: $javaVer" -ForegroundColor Green
} else {
  Write-Host "[MISSING] Java JDK 21 not found in PATH." -ForegroundColor Red
}

# 2. Optionally install Android Studio via winget
if ($InstallStudio) {
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if ($winget) {
    Write-Host "`nInstalling Android Studio via winget..." -ForegroundColor Yellow
    & winget install --id Google.AndroidStudio -e --source winget
  } else {
    Write-Host "[ERROR] winget not available. Download Android Studio from https://developer.android.com/studio" -ForegroundColor Red
  }
}

# 3. Locate Android SDK
$sdkCandidates = @(
  $env:ANDROID_HOME,
  $env:ANDROID_SDK_ROOT,
  (Join-Path $env:LOCALAPPDATA "Android\Sdk"),
  "C:\Android\Sdk"
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique

$sdkPath = $sdkCandidates | Select-Object -First 1
if ($sdkPath) {
  Write-Host "[OK] Android SDK found: $sdkPath" -ForegroundColor Green
  $adbPath = Join-Path $sdkPath "platform-tools\adb.exe"
  $plat36 = Join-Path $sdkPath "platforms\android-36"
  if (Test-Path $adbPath) {
    Write-Host "[OK] adb.exe found" -ForegroundColor Green
  } else {
    Write-Host "[WARN] platform-tools\adb.exe missing inside $sdkPath" -ForegroundColor Yellow
  }
  if (Test-Path $plat36) {
    Write-Host "[OK] Android API 36 platform installed (matches android/variables.gradle)" -ForegroundColor Green
  } else {
    Write-Host "[WARN] Android API 36 platform missing. Open Android Studio -> SDK Manager -> install Android 16 (API 36)." -ForegroundColor Yellow
  }

  if ($ConfigureEnv) {
    [Environment]::SetEnvironmentVariable("ANDROID_HOME", $sdkPath, "User")
    $ptDir = Join-Path $sdkPath "platform-tools"
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($userPath -notlike "*$ptDir*") {
      [Environment]::SetEnvironmentVariable("Path", "$userPath;$ptDir", "User")
    }
    Write-Host "[OK] Saved ANDROID_HOME & platform-tools to User environment variables. Restart terminal to pick them up." -ForegroundColor Green
  }
} else {
  Write-Host "[MISSING] Android SDK not installed yet." -ForegroundColor Red
  Write-Host "  -> Run: pnpm run android:check -- -InstallStudio" -ForegroundColor Yellow
  Write-Host "     (or download from https://developer.android.com/studio)" -ForegroundColor Yellow
  Write-Host "  -> Open Android Studio once to let its SDK Setup Wizard download Android SDK + Platform-Tools." -ForegroundColor Yellow
  Write-Host "  -> Then run: pnpm run android:check -- -ConfigureEnv" -ForegroundColor Yellow
}

# 4. Check Firebase config files
$stagingGs = Test-Path "android/app/src/staging/google-services.json"
$prodGs = Test-Path "android/app/src/production/google-services.json"
$rootGs = Test-Path "android/app/google-services.json"
Write-Host ("`n[INFO] google-services.json -> staging: {0}, production: {1}, root fallback: {2}" -f $stagingGs, $prodGs, $rootGs)

# 5. Check connected devices if adb is available
$adbCmd = Get-Command adb -ErrorAction SilentlyContinue
if (-not $adbCmd -and $sdkPath -and (Test-Path (Join-Path $sdkPath "platform-tools\adb.exe"))) {
  $adbCmd = Join-Path $sdkPath "platform-tools\adb.exe"
}
if ($adbCmd) {
  Write-Host "`nConnected Android devices (adb devices):" -ForegroundColor Cyan
  & $adbCmd devices
}
