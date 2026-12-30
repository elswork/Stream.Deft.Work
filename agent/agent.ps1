<#
.SYNOPSIS
    Stream.Deft.Work — Agente nativo para Windows en PowerShell (sin dependencias).
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\agent.ps1 -Room ABC123
.EXAMPLE
    .\agent.ps1 -Room MAIN -Sensitivity 1.6 -Joystick off -DryRun
#>

param(
    [string]$ServerUrl = "https://stream.deft.work",
    [string]$Room = "MAIN",
    [double]$Sensitivity = 1.4,
    [ValidateSet("off", "mouse", "arrows")]
    [string]$Joystick = "off",
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

function Normalize-Room([string]$raw) {
    $clean = ($raw.ToUpper() -replace '[^A-Z0-9]', '')
    if ($clean -match '^[A-Z0-9]{4,12}$') { return $clean }
    return "MAIN"
}

$Room = Normalize-Room $Room
$BaseHttp = $ServerUrl.TrimEnd('/')
$WsBase = $BaseHttp -replace '^https://', 'wss://' -replace '^http://', 'ws://'
$WsUri = [Uri]"$WsBase/socket.io/?EIO=4&transport=websocket&room=$Room"

# Native Win32 input helpers (no external installs needed)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Threading;

public static class StreamNativeInput {
    [StructLayout(LayoutKind.Sequential)]
    public struct POINT {
        public int X;
        public int Y;
    }

    [DllImport("user32.dll")]
    public static extern bool GetCursorPos(out POINT lpPoint);

    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int X, int Y);

    [DllImport("user32.dll")]
    public static extern void mouse_event(uint dwFlags, int dx, int dy, uint dwData, UIntPtr dwExtraInfo);

    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

    [DllImport("user32.dll")]
    public static extern bool LockWorkStation();

    [DllImport("user32.dll")]
    private static extern IntPtr GetDC(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);

    [DllImport("gdi32.dll")]
    private static extern uint GetPixel(IntPtr hdc, int nXPos, int nYPos);

    private const uint MOUSEEVENTF_LEFTDOWN  = 0x0002;
    private const uint MOUSEEVENTF_LEFTUP    = 0x0004;
    private const uint MOUSEEVENTF_RIGHTDOWN = 0x0008;
    private const uint MOUSEEVENTF_RIGHTUP   = 0x0010;
    private const uint KEYEVENTF_KEYUP       = 0x0002;

    public static void MoveRelative(int dx, int dy) {
        POINT p;
        if (GetCursorPos(out p)) {
            if (p.X == 0 && p.Y == 0) {
                throw new InvalidOperationException("FAILSAFE");
            }
            SetCursorPos(p.X + dx, p.Y + dy);
        }
    }

    public static void Click(bool right) {
        if (right) {
            mouse_event(MOUSEEVENTF_RIGHTDOWN, 0, 0, 0, UIntPtr.Zero);
            mouse_event(MOUSEEVENTF_RIGHTUP,   0, 0, 0, UIntPtr.Zero);
        } else {
            mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, UIntPtr.Zero);
            mouse_event(MOUSEEVENTF_LEFTUP,   0, 0, 0, UIntPtr.Zero);
        }
    }

    public static void KeyTap(byte vk) {
        keybd_event(vk, 0, 0, UIntPtr.Zero);
        Thread.Sleep(10);
        keybd_event(vk, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    }

    public static void KeyCombo(params byte[] vks) {
        foreach (byte vk in vks) {
            keybd_event(vk, 0, 0, UIntPtr.Zero);
            Thread.Sleep(10);
        }
        for (int i = vks.Length - 1; i >= 0; i--) {
            keybd_event(vks[i], 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
            Thread.Sleep(10);
        }
    }

    public static string GetPixelInfo() {
        POINT p;
        if (!GetCursorPos(out p)) return "No disponible";
        IntPtr hdc = GetDC(IntPtr.Zero);
        uint pixel = GetPixel(hdc, p.X, p.Y);
        ReleaseDC(IntPtr.Zero, hdc);
        uint r = pixel & 0xFF;
        uint g = (pixel >> 8) & 0xFF;
        uint b = (pixel >> 16) & 0xFF;
        return string.Format("X: {0}, Y: {1} · Color: #{2:x2}{3:x2}{4:x2}", p.X, p.Y, r, g, b);
    }
}
"@

# Virtual-Key codes
$VK = @{
    ENTER       = [byte]0x0D
    BACKSPACE   = [byte]0x08
    ESC         = [byte]0x1B
    LEFT        = [byte]0x25
    UP          = [byte]0x26
    RIGHT       = [byte]0x27
    DOWN        = [byte]0x28
    NUM0        = [byte]0x30
    NUM1        = [byte]0x31
    NUM2        = [byte]0x32
    NUM3        = [byte]0x33
    NUM4        = [byte]0x34
    NUM5        = [byte]0x35
    NUM6        = [byte]0x36
    NUM7        = [byte]0x37
    NUM8        = [byte]0x38
    NUM9        = [byte]0x39
    F5          = [byte]0x74
    CTRL        = [byte]0x11
    SHIFT       = [byte]0x10
    LWIN        = [byte]0x5B
    B           = [byte]0x42
    L           = [byte]0x4C
    S           = [byte]0x53
    V           = [byte]0x56
    Z           = [byte]0x5A
    MEDIA_NEXT  = [byte]0xB0
    MEDIA_PREV  = [byte]0xB1
    MEDIA_PLAY  = [byte]0xB3
    VOL_MUTE    = [byte]0xAD
    VOL_DOWN    = [byte]0xAE
    VOL_UP      = [byte]0xAF
}

function Paste-Text([string]$text) {
    if ([string]::IsNullOrEmpty($text)) { return }
    $prev = ""
    try { $prev = Get-Clipboard -Raw -ErrorAction SilentlyContinue } catch {}
    Set-Clipboard -Value $text
    [StreamNativeInput]::KeyCombo($VK.CTRL, $VK.V)
    Start-Sleep -Milliseconds 60
    try {
        if ($null -ne $prev) { Set-Clipboard -Value $prev }
    } catch {}
}

function Handle-Action([string]$id, [string]$label) {
    Write-Host "[ACTION] $id ($label)"
    if ($DryRun) { return }

    switch ($id) {
        { $_ -in @("enter", "action-2") } { [StreamNativeInput]::KeyTap($VK.ENTER) }
        "esc"                             { [StreamNativeInput]::KeyTap($VK.ESC) }
        "undo"                            { [StreamNativeInput]::KeyCombo($VK.CTRL, $VK.Z) }
        "screenshot"                      { [StreamNativeInput]::KeyCombo($VK.LWIN, $VK.SHIFT, $VK.S) }
        "mute"                            { [StreamNativeInput]::KeyTap($VK.VOL_MUTE) }
        "lock"                            { [void][StreamNativeInput]::LockWorkStation() }
        { $_ -in @("notepad", "action-1") } { Start-Process notepad.exe }
        { $_ -in @("pixel", "action-3") } { Write-Host "[PIXEL] $([StreamNativeInput]::GetPixelInfo())" }
        # Presentacion
        "slide-prev"                      { [StreamNativeInput]::KeyTap($VK.LEFT) }
        "slide-next"                      { [StreamNativeInput]::KeyTap($VK.RIGHT) }
        "slide-start"                     { [StreamNativeInput]::KeyTap($VK.F5) }
        "slide-end"                       { [StreamNativeInput]::KeyTap($VK.ESC) }
        "screen-black"                    { [StreamNativeInput]::KeyTap($VK.B) }
        "laser"                           { [StreamNativeInput]::KeyCombo($VK.CTRL, $VK.L) }
        # Media
        "media-prev"                      { [StreamNativeInput]::KeyTap($VK.MEDIA_PREV) }
        "media-play"                      { [StreamNativeInput]::KeyTap($VK.MEDIA_PLAY) }
        "media-next"                      { [StreamNativeInput]::KeyTap($VK.MEDIA_NEXT) }
        "vol-down"                        { [StreamNativeInput]::KeyTap($VK.VOL_DOWN) }
        "vol-up"                          { [StreamNativeInput]::KeyTap($VK.VOL_UP) }
        # Modo IA (teclado numerico + flechas + borrar)
        "key-0"                           { [StreamNativeInput]::KeyTap($VK.NUM0) }
        "key-1"                           { [StreamNativeInput]::KeyTap($VK.NUM1) }
        "key-2"                           { [StreamNativeInput]::KeyTap($VK.NUM2) }
        "key-3"                           { [StreamNativeInput]::KeyTap($VK.NUM3) }
        "key-4"                           { [StreamNativeInput]::KeyTap($VK.NUM4) }
        "key-5"                           { [StreamNativeInput]::KeyTap($VK.NUM5) }
        "key-6"                           { [StreamNativeInput]::KeyTap($VK.NUM6) }
        "key-7"                           { [StreamNativeInput]::KeyTap($VK.NUM7) }
        "key-8"                           { [StreamNativeInput]::KeyTap($VK.NUM8) }
        "key-9"                           { [StreamNativeInput]::KeyTap($VK.NUM9) }
        "key-backspace"                   { [StreamNativeInput]::KeyTap($VK.BACKSPACE) }
        "arrow-up"                        { [StreamNativeInput]::KeyTap($VK.UP) }
        "arrow-down"                      { [StreamNativeInput]::KeyTap($VK.DOWN) }
        "arrow-left"                      { [StreamNativeInput]::KeyTap($VK.LEFT) }
        "arrow-right"                     { [StreamNativeInput]::KeyTap($VK.RIGHT) }
        # Dev
        "dev-terminal"                    { Start-Process wt.exe -ErrorAction SilentlyContinue; if (-not $?) { Start-Process cmd.exe } }
        default                           { Write-Host "[INFO] Accion sin mapeo local: $id" }
    }
}

$script:LastArrowTick = [Environment]::TickCount

function Handle-Event($evt) {
    if ($null -eq $evt) { return }
    $type = [string]$evt.type
    $id = [string]$evt.id
    $label = if ($evt.label) { [string]$evt.label } else { $id }

    switch ($type) {
        "touchpad" {
            if ($id -eq "move" -and $evt.data) {
                $dx = [int][Math]::Round([double]$evt.data.dx * $Sensitivity)
                $dy = [int][Math]::Round([double]$evt.data.dy * $Sensitivity)
                if (-not $DryRun -and ($dx -ne 0 -or $dy -ne 0)) {
                    [StreamNativeInput]::MoveRelative($dx, $dy)
                }
            } elseif ($id -eq "click") {
                Write-Host "[TOUCHPAD] Clic izquierdo"
                if (-not $DryRun) { [StreamNativeInput]::Click($false) }
            } elseif ($id -eq "right-click") {
                Write-Host "[TOUCHPAD] Clic derecho"
                if (-not $DryRun) { [StreamNativeInput]::Click($true) }
            }
        }
        "typer" {
            $text = [string]$evt.text
            if ($text.Length -gt 500) { $text = $text.Substring(0, 500) }
            Write-Host "[TYPER] $text"
            if (-not $DryRun) { Paste-Text $text }
        }
        "action" {
            Handle-Action $id $label
        }
        "joystick" {
            if ($Joystick -eq "off" -or -not $evt.data) { return }
            $angle = [double]$evt.data.angle
            $dist = [double]$evt.data.distance
            if ($dist -le 5) { return }
            if ($Joystick -eq "mouse") {
                $rad = $angle * [Math]::PI / 180.0
                $dx = [int][Math]::Round([Math]::Cos($rad) * ($dist / 8.0) * $Sensitivity)
                $dy = [int][Math]::Round(-[Math]::Sin($rad) * ($dist / 8.0) * $Sensitivity)
                if (-not $DryRun -and ($dx -ne 0 -or $dy -ne 0)) {
                    [StreamNativeInput]::MoveRelative($dx, $dy)
                }
            } elseif ($Joystick -eq "arrows") {
                $now = [Environment]::TickCount
                if (($now - $script:LastArrowTick) -lt 140) { return }
                $script:LastArrowTick = $now
                $key = if ($angle -ge 45 -and $angle -lt 135) { "UP" }
                       elseif ($angle -ge 135 -and $angle -lt 225) { "LEFT" }
                       elseif ($angle -ge 225 -and $angle -lt 315) { "DOWN" }
                       else { "RIGHT" }
                Write-Host "[JOYSTICK] $key"
                if (-not $DryRun) { [StreamNativeInput]::KeyTap($VK[$key]) }
            }
        }
    }
}

function Send-WsText($ws, [string]$text) {
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($text)
    $seg = New-Object System.ArraySegment[byte](,$bytes)
    $ws.SendAsync($seg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, [System.Threading.CancellationToken]::None).Wait()
}

function Receive-WsText($ws) {
    $buffer = New-Object byte[] 8192
    $ms = New-Object System.IO.MemoryStream
    try {
        do {
            $seg = New-Object System.ArraySegment[byte](,$buffer)
            $res = $ws.ReceiveAsync($seg, [System.Threading.CancellationToken]::None).GetAwaiter().GetResult()
            if ($res.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) {
                return $null
            }
            $ms.Write($buffer, 0, $res.Count)
        } while (-not $res.EndOfMessage)
        return [System.Text.Encoding]::UTF8.GetString($ms.ToArray())
    } finally {
        $ms.Dispose()
    }
}

Write-Host "Iniciando Stream.Deft.Work PowerShell Agent (sala=$Room, dryRun=$DryRun)..." -ForegroundColor Cyan
Write-Host "FailSafe: mueve el raton a la esquina superior izquierda (0,0) para detener." -ForegroundColor DarkGray

while ($true) {
    $ws = New-Object System.Net.WebSockets.ClientWebSocket
    try {
        $ws.ConnectAsync($WsUri, [System.Threading.CancellationToken]::None).GetAwaiter().GetResult()
        Write-Host "[OK] Conectado a $WsUri" -ForegroundColor Green
        Write-Host "[URL] Abre en tu movil: $BaseHttp/?room=$Room" -ForegroundColor Yellow

        while ($ws.State -eq [System.Net.WebSockets.WebSocketState]::Open) {
            $msg = Receive-WsText $ws
            if ($null -eq $msg) { break }

            if ($msg -eq "2") {
                # Engine.IO ping -> pong
                Send-WsText $ws "3"
                continue
            }

            if ($msg.StartsWith("0")) {
                # Engine.IO open -> connect Socket.IO namespace /monitor
                Send-WsText $ws "40/monitor,"
                continue
            }

            if ($msg.StartsWith("42/monitor,")) {
                $jsonPart = $msg.Substring("42/monitor,".Length)
                $parsed = $jsonPart | ConvertFrom-Json
                if ($parsed.Count -ge 2) {
                    $eventName = [string]$parsed[0]
                    $payload = $parsed[1]
                    if ($eventName -eq "event") {
                        Handle-Event $payload
                    } elseif ($eventName -eq "room-joined") {
                        Write-Host "[ROOM] $Room activa (mandos=$($payload.controllers))" -ForegroundColor Cyan
                    } elseif ($eventName -eq "room-state") {
                        Write-Host "[STATE] Mandos: $($payload.controllers) · Monitores: $($payload.monitors) · Eventos: $($payload.eventsCount)" -ForegroundColor DarkCyan
                    }
                }
            }
        }
    } catch {
        if ($_.Exception.Message -match "FAILSAFE" -or $_.Exception.InnerException.Message -match "FAILSAFE") {
            Write-Host "[SAFETY] FailSafe activado (0,0). Saliendo..." -ForegroundColor Red
            break
        }
        Write-Host "[WARN] Conexion perdida: $($_.Exception.Message). Reintentando en 3s..." -ForegroundColor Yellow
    } finally {
        if ($ws) { $ws.Dispose() }
    }
    Start-Sleep -Seconds 3
}
