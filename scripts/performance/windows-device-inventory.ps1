$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms

$displaySource = @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public static class AlaxeeDisplayInventory {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
    private struct DEVMODE {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
        public short dmSpecVersion;
        public short dmDriverVersion;
        public short dmSize;
        public short dmDriverExtra;
        public int dmFields;
        public int dmPositionX;
        public int dmPositionY;
        public int dmDisplayOrientation;
        public int dmDisplayFixedOutput;
        public short dmColor;
        public short dmDuplex;
        public short dmYResolution;
        public short dmTTOption;
        public short dmCollate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
        public short dmLogPixels;
        public int dmBitsPerPel;
        public int dmPelsWidth;
        public int dmPelsHeight;
        public int dmDisplayFlags;
        public int dmDisplayFrequency;
        public int dmICMMethod;
        public int dmICMIntent;
        public int dmMediaType;
        public int dmDitherType;
        public int dmReserved1;
        public int dmReserved2;
        public int dmPanningWidth;
        public int dmPanningHeight;
    }

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern bool EnumDisplaySettings(string deviceName, int modeNum, ref DEVMODE devMode);

    public static object[] Read() {
        var output = new List<object>();
        foreach (var screen in Screen.AllScreens) {
            var mode = new DEVMODE();
            mode.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
            bool ok = EnumDisplaySettings(screen.DeviceName, -1, ref mode);
            output.Add(new Dictionary<string, object> {
                { "deviceName", screen.DeviceName },
                { "x", screen.Bounds.X },
                { "y", screen.Bounds.Y },
                { "width", screen.Bounds.Width },
                { "height", screen.Bounds.Height },
                { "refreshRateHz", ok ? mode.dmDisplayFrequency : 0 },
                { "isPrimary", screen.Primary }
            });
        }
        return output.ToArray();
    }
}
'@
Add-Type -TypeDefinition $displaySource -ReferencedAssemblies @('System.Windows.Forms.dll', 'System.Drawing.dll')

$os = Get-CimInstance Win32_OperatingSystem | Select-Object -First 1 Caption, Version, BuildNumber, OSArchitecture
$gpus = @(Get-CimInstance Win32_VideoController | ForEach-Object {
    [PSCustomObject]@{
        name = $_.Name
        driverVersion = $_.DriverVersion
        videoProcessor = $_.VideoProcessor
        currentRefreshRateHz = $_.CurrentRefreshRate
        adapterRamBytes = $_.AdapterRAM
        pnpDeviceId = $_.PNPDeviceID
    }
})
$displays = @([AlaxeeDisplayInventory]::Read() | ForEach-Object { $_ })
$recommended = $displays | Sort-Object @{ Expression = { [int]$_.refreshRateHz }; Descending = $true }, @{ Expression = { [int]$_.width * [int]$_.height }; Descending = $true } | Select-Object -First 1
if ($recommended) {
    foreach ($display in $displays) {
        $display | Add-Member -NotePropertyName isRecommended -NotePropertyValue ($display.deviceName -eq $recommended.deviceName) -Force
    }
}
[PSCustomObject]@{
    os = $os
    gpus = $gpus
    displays = $displays
    recommendedDisplay = $recommended
    qpcClock = [PSCustomObject]@{
        source = 'System.Diagnostics.Stopwatch / Windows QueryPerformanceCounter'
        isHighResolution = [System.Diagnostics.Stopwatch]::IsHighResolution
        frequencyHz = [System.Diagnostics.Stopwatch]::Frequency
    }
} | ConvertTo-Json -Depth 6 -Compress
