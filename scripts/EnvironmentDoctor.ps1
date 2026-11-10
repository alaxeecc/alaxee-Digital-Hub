<#
.SYNOPSIS
  EnvironmentDoctor — 确定性运行环境诊断脚本。
  识别操作系统、Shell、Node/npm、Git/GitHub CLI、PATH 与关键环境变量。

.DESCRIPTION
  供 Cline/Agent 在项目起始时快速确认实际运行环境，
  避免假设环境符合文档描述。仅读取、不修改系统配置。

.USAGE
  pwsh .\scripts\EnvironmentDoctor.ps1

.NOTES
  Windows PowerShell 7 编写与验证。输出为人类可读的报告格式。
#>

[CmdletBinding()]
param(
    [switch]$Json
)

function Get-ToolVersion {
    param([string]$Name, [string[]]$Candidates)

    foreach ($cmd in $Candidates) {
        $resolved = Get-Command $cmd -ErrorAction SilentlyContinue |
                    Where-Object { $_.CommandType -in 'Application', 'ExternalCommand', 'Alias' } |
                    Select-Object -First 1
        # Windows npm/pnpm/yarn are often .cmd shims; fall back to explicit PATH scan
        if (-not $resolved -or -not $resolved.Source) {
            foreach ($dir in ($ENV:PATH -split ';')) {
                if (-not $dir) { continue }
                foreach ($ext in @('.cmd', '.exe', '.ps1')) {
                    $full = Join-Path $dir "$cmd$ext"
                    if (Test-Path -LiteralPath $full -PathType Leaf) {
                        $resolved = [pscustomobject]@{ Source = $full }
                        break
                    }
                }
                if ($resolved) { break }
            }
        }
        if ($resolved) {
            $raw = $null
            try { $raw = & $cmd --version 2>$null } catch { $raw = $null }
            if (-not $raw) {
                try { $raw = & $cmd /? 2>$null | Select-Object -First 1 } catch { $raw = $null }
            }
            [PSCustomObject]@{
                Name    = $Name
                Found   = $true
                Version = ($raw -split "`r?`n" | Select-Object -First 1)
                Path    = $resolved.Source
            }
            return
        }
    }
    [PSCustomObject]@{ Name = $Name; Found = $false; Version = $null; Path = $null }
}

$envPath = $ENV:PATH -replace '\\', '/'

$report = [PSCustomObject]@{
    Hostname = $ENV:COMPUTERNAME
    User     = $ENV:USERNAME
    Cwd      = (Resolve-Path .).Path -replace '\\', '/'
    Shell = @(
        [PSCustomObject]@{ Name='pwsh(Present)'; Version=$PSVersionTable.PSVersion.ToString(); Found=$true },
        [PSCustomObject]@{ Name='pwsh(Path)'; Found=([bool](Get-Command pwsh -ErrorAction SilentlyContinue)); Path=if($c=Get-Command pwsh -EA SilentlyContinue){$c.Source}else{$null} }
    )
    Node = Get-ToolVersion 'node' @('node')
    Npm  = Get-ToolVersion 'npm' @('npm')
    Git  = Get-ToolVersion 'git' @('git')
    Gh   = Get-ToolVersion 'gh' @('gh')
    Env = @(
        [PSCustomObject]@{ Key='SYSTEMROOT'; Value=$ENV:SYSTEMROOT },
        [PSCustomObject]@{ Key='ProgramFiles'; Value=$ENV:ProgramFiles },
        [PSCustomObject]@{ Key='LOCALAPPDATA'; Value=$ENV:LOCALAPPDATA },
        [PSCustomObject]@{ Key='NODE_PATH'; Value=if($ENV:NODE_PATH){$ENV:NODE_PATH}else{'<unset>'} }
    )
    Path = $envPath
}

if ($Json) {
    $report | ConvertTo-Json -Depth 10
}
else {
    function Show-Row([string]$k, $v) {
        if ($v -is [System.Array]) {
            Write-Host ""
            Write-Host ("{0}:" -f $k) -ForegroundColor Cyan
            foreach ($item in $v) {
                $found = if ($item.PSObject.Properties.Name -contains 'Found') { $item.Found } else { $null }
                $ver   = if ($item.PSObject.Properties.Name -contains 'Version') { $item.Version } else { '' }
                $path  = if ($item.PSObject.Properties.Name -contains 'Path') { $item.Path } else { '' }
                $color = if ($found) { 'Green' } else { 'Red' }
                $mark  = if ($found) { '[OK]' } else { '[!!]' }
                if ($item.PSObject.Properties.Name -contains 'Version') { Write-Host ("  {0} {1} v{2}" -f $mark, $item.Name, $ver) -ForegroundColor $color }
                elseif ($item.PSObject.Properties.Name -contains 'Key') { Write-Host ("  {0}: {1}" -f $item.Key, $item.Value) -ForegroundColor $color }
                else { Write-Host ("  {0} {1}" -f $mark, $item.Name) -ForegroundColor $color }
                if ($item.PSObject.Properties.Name -contains 'Path') { Write-Host ("   path:    {0}" -f $path) -ForegroundColor DarkGray }
            }
        }
        else {
            Write-Host ("{0,-14}: {1}" -f $k, $v)
        }
    }

    Write-Host "=== EnvironmentDoctor ===" -ForegroundColor Yellow
    Show-Row 'OS'   ($PSVersionTable.OS)
    Show-Row 'PS'   $PSVersionTable.PSVersion.ToString()
    Show-Row 'Node' $report.Node
    Show-Row 'Npm'  $report.Npm
    Show-Row 'Git'  $report.Git
    Show-Row 'Gh'   $report.Gh
    Write-Host ""
    Write-Host "Key environment variables:" -ForegroundColor Cyan
    foreach ($e in $report.Env) {
        Write-Host ("  {0,-14}: {1}" -f $e.Key, $e.Value)
    }
    Write-Host ""
    Write-Host "PATH:" -ForegroundColor Cyan
    Write-Host $envPath
}