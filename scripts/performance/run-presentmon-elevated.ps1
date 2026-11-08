param(
    [Parameter(Mandatory = $true)][string]$ExecutablePath,
    [Parameter(Mandatory = $true)][string]$ArgumentLine,
    [Parameter(Mandatory = $true)][string]$PidFile
)
$ErrorActionPreference = 'Stop'
$process = Start-Process -FilePath $ExecutablePath -ArgumentList $ArgumentLine -Verb RunAs -PassThru -WindowStyle Hidden
[System.IO.File]::WriteAllText($PidFile, [string]$process.Id)
