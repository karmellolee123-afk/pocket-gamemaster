$ErrorActionPreference = 'Stop'
try {
    $root = $PSScriptRoot
    $app = Join-Path (Split-Path $root -Parent) 'resources\app'
    if (-not (Test-Path -LiteralPath (Join-Path $app 'package.json'))) { throw 'Run this restore from its original backup directory.' }
    $items = Get-Content -LiteralPath (Join-Path $root 'restore-manifest.json') -Raw | ConvertFrom-Json
    while (Get-Process -Name 'Pocket Gamemaster' -ErrorAction SilentlyContinue) { Read-Host 'Close Pocket Gamemaster, then press Enter' | Out-Null }
    foreach ($item in $items) {
        if ($item.path -notmatch '^(renderer/[a-zA-Z0-9_./-]+|main/(store|bridge)\.js)$' -or $item.path -match '(?:^|/)\.\.(?:/|$)') { throw 'Invalid backup path.' }
        $target = Join-Path $app $item.path
        if (-not (Test-Path -LiteralPath $target) -or (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant() -ne $item.sha256) { throw "The installed file has changed: $($item.path). No files restored." }
        if ($item.existed -and -not (Test-Path -LiteralPath (Join-Path $root $item.path))) { throw 'Backup file missing.' }
    }
    foreach ($item in $items) {
        $target = Join-Path $app $item.path
        if ($item.existed) { Copy-Item -LiteralPath (Join-Path $root $item.path) -Destination $target -Force }
        else { Remove-Item -LiteralPath $target -Force }
    }
    Write-Host 'Previous application files restored.' -ForegroundColor Green
    exit 0
} catch { Write-Error -ErrorAction Continue $_; exit 1 }
