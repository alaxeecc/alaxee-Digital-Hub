<#
.SYNOPSIS
  ProjectDoctor — 确定性项目诊断脚本。
  识别项目类型、技术栈、依赖管理器，以及可用的 build/test/qa/deploy 命令与 Git 状态。

.DESCRIPTION
  供 Cline/Agent 在陌生项目起始时快速建立准确的项目模型，
  避免猜测命令或假设依赖管理器。优先读取 package.json / lockfile / CI 工作流等真实证据。

.USAGE
  pwsh .\scripts\ProjectDoctor.ps1

.NOTES
  Windows PowerShell 7 编写与验证。只读检查，不修改任何文件。
#>

[CmdletBinding()]
param(
    [string]$Target = (Resolve-Path .).Path,
    [switch]$Json
)

function Get-JsonFile([string]$Path) {
    if (Test-Path $Path) {
        try { return Get-Content $Path -Raw | ConvertFrom-Json } catch { $null }
    }
    $null
}

# 1. 依赖管理器证据
$packageJson = Get-JsonFile (Join-Path $Target 'package.json')
$packageJsonCjs = Get-JsonFile (Join-Path $Target 'package.cjs.json')
$lockfiles = @()
foreach ($lf in @('package-lock.json','yarn.lock','pnpm-lock.yaml','npm-shrinkwrap.json')) {
    if (Test-Path (Join-Path $Target $lf)) { $lockfiles += $lf }
}

$packageManger = 'unknown'
if ($packageJson -or $lockfiles) {
    if ('yarn.lock' -in $lockfiles) { $packageManger = 'yarn' }
    elseif ('pnpm-lock.yaml' -in $lockfiles) { $packageManger = 'pnpm' }
    elseif ('package-lock.json' -in $lockfiles -or 'npm-shrinkwrap.json' -in $lockfiles) { $packageManger = 'npm' }
    elseif ($packageJson) { $packageManger = 'npm-or-no-lockfile' }
}

# 2. build/test/qa/deploy 命令
$commands = @{}
if ($packageJson.scripts) {
    foreach ($s in $packageJson.scripts.PSObject.Properties) {
        $commands[$s.Name] = $s.Value
    }
}

# 3. CI 工作流证据
$workflows = Get-ChildItem (Join-Path $Target '.github/workflows') -Filter '*.yml' -ErrorAction SilentlyContinue
$workflowsYaml = Get-ChildItem (Join-Path $Target '.github/workflows') -Filter '*.yaml' -ErrorAction SilentlyContinue
$workflowNames = @()
if ($workflows) { $workflowNames += $workflows.Name }
if ($workflowsYaml) { $workflowNames += $workflowsYaml.Name }

# 4. 部署平台线索
$deployHints = @()
$deployHints += if ((Test-Path (Join-Path $Target 'vercel.json'))) { 'vercel' }
$deployHints += if ((Test-Path (Join-Path $Target 'netlify.json')) -or (Test-Path (Join-Path $Target 'netlify.toml'))) { 'netlify' }
$deployHints += if ((Test-Path (Join-Path $Target 'wrangler.jsonc')) -or (Test-Path (Join-Path $Target 'wrangler.toml'))) { 'cloudflare-workers' }
$deployHints += if ((Test-Path (Join-Path $Target 'supabase'))) { 'supabase' }
$deployHints += if ((Test-Path (Join-Path $Target 'cloudflare'))) { 'cloudflare-pages' }
if ($workflowNames | Where-Object { $_ -match 'pages|cloudflare' }) { $deployHints += 'cloudflare-pages(ci' }
if ($deployHints.Count -and $deployHints[-1] -notmatch 'ci$') { $deployHints[-1] += ')' }

# 5. Git 状态（仅本地仓库）
$gitInfo = $null
$gitStatus = $null
$gitStatusCount = $null
$hasGit = $false
if (Test-Path (Join-Path $Target '.git')) {
    $hasGit = $true
    try { $gitInfo = & git -C $Target rev-parse --abbrev-ref HEAD 2>$null } catch { $gitInfo = $null }
    try { $gitInfoSha = & git -C $Target rev-parse --short HEAD 2>$null } catch { $gitInfoSha = $null }
    try { $gitStatus = & git -C $Target status --short 2>$null } catch { $gitStatus = $null }
    if ($gitStatus) { $gitStatusCount = ($gitStatus -split "`r?`n" | Where-Object { $_ }).Count }
}

$report = [PSCustomObject]@{
    Target       = $Target -replace '\\', '/'
    Type         = if ($packageJson) { 'npm/node' } elseif ($lockfiles.Count) { 'dependency-locked' } else { 'unknown' }
    PackageMgr   = $packageManger
    NodeEngines  = if ($packageJson.engines) { $packageJson.engines } else { $null }
    Scripts      = $commands
    Lockfiles    = $lockfiles
    Workflows    = $workflowNames
    DeployHints  = $deployHints
    GitPresent   = $hasGit
    CurrentBranch= if ($hasGit) { $gitInfo } else { $null }
    HeadSha      = if ($hasGit) { $gitInfoSha } else { $null }
    Uncommitted  = $gitStatusCount
}

if ($Json) {
    $report | ConvertTo-Json -Depth 10 -Compress
    return
}

Write-Host "=== ProjectDoctor ===" -ForegroundColor Yellow
Write-Host ("Target     : {0}" -f $report.Target)
Write-Host ("Project    : {0}" -f $report.Type)
Write-Host ("PackageMgr : {0}" -f $report.PackageMgr)
if ($report.NodeEngines) {
    $engines = @()
    foreach ($p in $report.NodeEngines.PSObject.Properties) { $engines += "$($p.Name) $($p.Value)" }
    Write-Host ("NodeEngine : {0}" -f ($engines -join ', '))
}
Write-Host ("Lockfiles  : {0}" -f ($(if($report.Lockfiles.Count){$report.Lockfiles -join ', '}else{'<none>'})))
Write-Host ("CI workflows: {0}" -f ($(if($report.Workflows.Count){$report.Workflows -join ', '}else{'<none>'})))
Write-Host ("Deploy hints: {0}" -f ($(if($report.DeployHints.Count){$report.DeployHints -join ', '}else{'<none>'})))

Write-Host ""
Write-Host "Available scripts:" -ForegroundColor Cyan
$scriptMap = @{}
if ($packageJson.scripts) { foreach ($p in $packageJson.scripts.PSObject.Properties) { $scriptMap[$p.Name] = $p.Value } }
$scriptNames = $scriptMap.Keys | Sort-Object
foreach ($name in $scriptNames) {
    Write-Host ("  {0,-12}: {1}" -f $name, $scriptMap[$name])
}

Write-Host ""
if ($report.GitPresent) {
    Write-Host ("Git branch : {0} ({1})" -f $report.CurrentBranch, $report.HeadSha)
    Write-Host ("Uncommitted: {0}" -f $report.Uncommitted)
    if ($report.Uncommitted -gt 0 -and $gitStatus) {
        Write-Host "  status:" -ForegroundColor DarkGray
        $gitStatus -split "`r?`n" | Where-Object { $_ } | Select-Object -First 20 | ForEach-Object { Write-Host ("    {0}" -f $_) -ForegroundColor DarkGray }
    }
}
else {
    Write-Host "Git: not a repository (no .git)" -ForegroundColor DarkGray
}