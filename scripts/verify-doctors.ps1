<#
.SYNOPSIS
  verify-doctors — 运行并校验 EnvironmentDoctor 与 ProjectDoctor。
  确认两个脚本都能正常退出（exit 0），无解析/运行时错误。
.USAGE
  pwsh .\scripts\verify-doctors.ps1
#>

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ok = $true

foreach ($rel in @('EnvironmentDoctor.ps1', 'ProjectDoctor.ps1')) {
    $full = Join-Path $PSScriptRoot $rel
    $out = & pwsh -NoProfile -File $full 2>$null
    $ec = $LASTEXITCODE
    if ($ec -ne 0) {
        Write-Host "FAIL: $rel (exit $ec)" -ForegroundColor Red
        $ok = $false
    }
    else {
        Write-Host "PASS: $rel" -ForegroundColor Green
    }
}

if ($ok) { Write-Host "`nAll doctor scripts OK." -ForegroundColor Green }
else { Write-Host "`nDoctor scripts reported errors." -ForegroundColor Red; exit 1 }