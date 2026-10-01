param([string]$Destination = 'C:\Temp\stayo-phase3-verify')
$ErrorActionPreference = 'Stop'
$source = Split-Path $PSScriptRoot -Parent
$destinationPath = [IO.Path]::GetFullPath($Destination)
if (-not $destinationPath.StartsWith('C:\Temp\stayo-phase3-verify', [StringComparison]::OrdinalIgnoreCase)) { throw 'Use a dedicated StayCo verification directory under C:\Temp.' }
if (Test-Path -LiteralPath $destinationPath) { throw 'Destination already exists; choose a fresh directory. Nothing was overwritten.' }
foreach ($ancestor in @('C:\', 'C:\Temp')) {
  if ((Get-Item -LiteralPath $ancestor).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Reparse-point ancestor: $ancestor" }
}
$links = [Collections.Generic.List[object]]::new()
function Copy-MaterializedTree([string]$From, [string]$To, [bool]$Dependencies = $false) {
  [void](New-Item -ItemType Directory -Path $To -Force)
  foreach ($item in Get-ChildItem -LiteralPath $From -Force) {
    if ($item.Name -like '.env*' -or $item.Name -in @('.git', '.firebase', '.firebaserc', '.firebase-data')) { continue }
    if ($item.FullName -eq (Join-Path $source 'functions\lib')) { continue }
    if (-not $Dependencies -and $item.Name -eq 'node_modules') { continue }
    $target = Join-Path $To $item.Name
    if ($item.LinkType -in @('Junction', 'SymbolicLink')) {
      if (-not $Dependencies) { throw "Unexpected source link: $($item.FullName)" }
      $linkTarget = [string]@($item.Target)[0]
      if (-not [IO.Path]::IsPathRooted($linkTarget)) { $linkTarget = Join-Path $item.DirectoryName $linkTarget }
      $linkTarget = [IO.Path]::GetFullPath($linkTarget)
      if (-not $linkTarget.StartsWith($source + '\', [StringComparison]::OrdinalIgnoreCase)) { throw "Dependency points outside repository: $($item.FullName)" }
      $links.Add(@{ Path = $target; Target = Join-Path $destinationPath $linkTarget.Substring($source.Length + 1) })
    } elseif ($item.PSIsContainer) {
      Copy-MaterializedTree $item.FullName $target $Dependencies
    } else {
      Copy-Item -LiteralPath $item.FullName -Destination $target
    }
  }
}
[void](New-Item -ItemType Directory -Path $destinationPath)
foreach ($directory in @('src', 'functions', 'public', 'docs', 'scripts')) {
  Copy-MaterializedTree (Join-Path $source $directory) (Join-Path $destinationPath $directory)
}
foreach ($name in @('package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.json', 'vitest.config.ts', 'vite.config.ts', 'index.html', 'firebase.json', 'firestore.rules', 'firestore.indexes.json', 'storage.rules', '.mise.toml')) {
  Copy-Item -LiteralPath (Join-Path $source $name) -Destination $destinationPath
}
[void](New-Item -ItemType Directory -Path (Join-Path $destinationPath '.figma\make') -Force)
Copy-Item -LiteralPath (Join-Path $source '.figma\make\site.json') -Destination (Join-Path $destinationPath '.figma\make\site.json')
Copy-MaterializedTree (Join-Path $source 'node_modules') (Join-Path $destinationPath 'node_modules') $true
Copy-MaterializedTree (Join-Path $source 'functions\node_modules') (Join-Path $destinationPath 'functions\node_modules') $true
foreach ($link in $links) {
  if (-not $link.Target.StartsWith($destinationPath + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Dependency target escaped verification directory.' }
  [void](New-Item -ItemType Junction -Path $link.Path -Target $link.Target)
}
[void](New-Item -ItemType Directory -Path (Join-Path $destinationPath '.runtime') -Force)
Copy-Item -LiteralPath 'C:\Users\vpatt\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' -Destination (Join-Path $destinationPath '.runtime\node.exe')
Copy-MaterializedTree (Join-Path $source '.tools\temurin21\jdk-21.0.12.1+1') (Join-Path $destinationPath '.runtime\jdk21')
Write-Output "Verification copy: $destinationPath"
Write-Output "Internal dependency links relocated: $($links.Count)"
Write-Output 'No environment files, Firebase project aliases, emulator data or credentials were copied.'
