param([Parameter(Mandatory = $true)][string]$ProfileMarker)
$ErrorActionPreference = 'Stop'
$processes = @(Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'")
$roots = @($processes | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($ProfileMarker, [StringComparison]::OrdinalIgnoreCase) -ge 0 })
$ids = New-Object 'System.Collections.Generic.HashSet[int]'
foreach ($root in $roots) { [void]$ids.Add([int]$root.ProcessId) }
$changed = $true
while ($changed) {
    $changed = $false
    foreach ($process in $processes) {
        if ($ids.Contains([int]$process.ParentProcessId) -and $ids.Add([int]$process.ProcessId)) { $changed = $true }
    }
}
[PSCustomObject]@{
    rootIds = @($roots | ForEach-Object { [int]$_.ProcessId })
    processIds = @($ids | Sort-Object)
} | ConvertTo-Json -Depth 4 -Compress
