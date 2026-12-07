param(
    [string]$OperatorName = "TIMACA Costos",
    [string]$SlotId = "",
    [string]$SipOrigin = ""
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$SupabaseUrl = "https://apwohxxbenrizyuibmst.supabase.co"
$SupabaseKey = "sb_publishable_rYUYypBWwijf6TI_bkjf6g_xAbfvx_k"
$CloudflaredDownloadUrl = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"

$MachineName = $env:COMPUTERNAME
if ([string]::IsNullOrWhiteSpace($SlotId)) {
    $SlotId = ($MachineName -replace '[^a-zA-Z0-9_-]', '-').ToLower()
}
$SlotId = $SlotId.ToLower()

Write-Host ""
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "  TIMACA COSTOS - CONECTOR EN VIVO A SIP (CLOUDFLARE TUNNEL)" -ForegroundColor Cyan
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "  Operador : $OperatorName ($MachineName)"
Write-Host "  Destino  : https://timaca-costos.vercel.app"
Write-Host ""

function Test-SipOrigin {
    param([string]$Origin)
    try {
        $uri = "$Origin/"
        $req = [System.Net.HttpWebRequest]::Create($uri)
        $req.Host = "sip.timaca.com"
        $req.Timeout = 3000
        $req.ReadWriteTimeout = 3000
        $req.AllowAutoRedirect = $false
        try {
            $resp = $req.GetResponse()
            $code = [int]$resp.StatusCode
            $resp.Close()
            return $code -gt 0 -and $code -lt 500
        } catch [System.Net.WebException] {
            if ($_.Exception.Response) {
                $code = [int]$_.Exception.Response.StatusCode
                $_.Exception.Response.Close()
                return $code -gt 0 -and $code -lt 500
            }
            return $false
        }
    } catch {
        return $false
    }
}

function Ensure-Cloudflared {
    $localExe = Join-Path $PSScriptRoot "cloudflared.exe"
    if (Test-Path $localExe) {
        return $localExe
    }
    $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($cmd) {
        return $cmd.Source
    }

    Write-Host "[1/3] Descargando cloudflared.exe por primera vez (~35 MB)..." -ForegroundColor Yellow
    try {
        Invoke-WebRequest -Uri $CloudflaredDownloadUrl -OutFile $localExe -UseBasicParsing
        if (Test-Path $localExe) {
            Write-Host "      Descarga completada: $localExe" -ForegroundColor Green
            return $localExe
        }
    } catch {
        Write-Host "ERROR descargando cloudflared: $($_.Exception.Message)" -ForegroundColor Red
        throw
    }
    throw "No se pudo obtener cloudflared.exe"
}

function Send-SupabaseTunnelStatus {
    param(
        [string]$TunnelUrl,
        [string]$OriginUsed,
        [bool]$IsActive
    )
    $nowIso = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    $bodyObj = @{
        id             = $SlotId
        tunnel_url     = $TunnelUrl
        operator_name  = $OperatorName
        machine_name   = $MachineName
        sip_origin     = $OriginUsed
        is_active      = $IsActive
        last_heartbeat = $nowIso
        updated_at     = $nowIso
    }
    $jsonBody = $bodyObj | ConvertTo-Json -Compress
    $headers = @{
        "apikey"        = $SupabaseKey
        "Authorization" = "Bearer $SupabaseKey"
        "Content-Type"  = "application/json"
        "Prefer"        = "resolution=merge-duplicates,return=minimal"
    }
    $endpoint = "$SupabaseUrl/rest/v1/costos_sip_tunnel?on_conflict=id"
    Invoke-RestMethod -Uri $endpoint -Method Post -Headers $headers -Body $jsonBody -TimeoutSec 10 | Out-Null
}

# Paso 1: Detectar acceso a SIP desde esta PC
Write-Host "[1/3] Buscando servidor SIP de TIMACA desde tu conexion..." -ForegroundColor Yellow
$candidates = @()
if (-not [string]::IsNullOrWhiteSpace($SipOrigin)) {
    $candidates += $SipOrigin.TrimEnd('/')
} else {
    $candidates += "http://192.168.10.147"
    $candidates += "http://sip.timaca.com.ve"
    $candidates += "http://sip.timaca.com"
}

$selectedOrigin = $null
foreach ($cand in $candidates) {
    Write-Host "      Probando $cand ..." -NoNewline
    if (Test-SipOrigin -Origin $cand) {
        Write-Host " CONECTADO!" -ForegroundColor Green
        $selectedOrigin = $cand
        break
    } else {
        Write-Host " sin respuesta" -ForegroundColor DarkGray
    }
}

if (-not $selectedOrigin) {
    Write-Host ""
    Write-Host "NO SE PUDO CONECTAR AL SERVIDOR SIP DESDE ESTA PC." -ForegroundColor Red
    Write-Host "Verifica que tengas encendida la VPN / red de TIMACA y vuelve a intentarlo." -ForegroundColor Yellow
    exit 1
}

# Paso 2: Asegurar binario cloudflared
$cfExe = Ensure-Cloudflared

# Paso 3: Iniciar tunel Cloudflare
Write-Host "[2/3] Abriendo tunel seguro Cloudflare hacia $selectedOrigin ..." -ForegroundColor Yellow
$logOut = Join-Path $PSScriptRoot "tunnel_stdout.log"
$logErr = Join-Path $PSScriptRoot "tunnel_stderr.log"
if (Test-Path $logOut) { Remove-Item $logOut -Force -ErrorAction SilentlyContinue }
if (Test-Path $logErr) { Remove-Item $logErr -Force -ErrorAction SilentlyContinue }

$cfArgs = @(
    "tunnel",
    "--url", $selectedOrigin,
    "--http-host-header", "sip.timaca.com",
    "--no-autoupdate"
)

$proc = Start-Process -FilePath $cfExe -ArgumentList $cfArgs -NoNewWindow -PassThru -RedirectStandardOutput $logOut -RedirectStandardError $logErr
$tunnelUrl = $null

try {
    $deadline = (Get-Date).AddSeconds(40)
    while ((Get-Date) -lt $deadline) {
        if ($proc.HasExited) {
            throw "cloudflared se cerro inesperadamente (codigo $($proc.ExitCode))."
        }
        foreach ($lf in @($logErr, $logOut)) {
            if (Test-Path $lf) {
                $txt = Get-Content $lf -Raw -ErrorAction SilentlyContinue
                if ($txt -match '(https://[a-z0-9-]+\.trycloudflare\.com)') {
                    $tunnelUrl = $Matches[1]
                    break
                }
            }
        }
        if ($tunnelUrl) { break }
        Start-Sleep -Milliseconds 600
    }

    if (-not $tunnelUrl) {
        throw "No se obtuvo la URL publica de trycloudflare.com dentro de 40 segundos."
    }

    Write-Host "      URL del tunel: $tunnelUrl" -ForegroundColor Green

    # Esperar propagacion DNS Cloudflare edge (2-5s)
    Start-Sleep -Seconds 3

    Write-Host "[3/3] Registrando tunel en Supabase para timaca-costos.vercel.app ..." -ForegroundColor Yellow
    try {
        Send-SupabaseTunnelStatus -TunnelUrl $tunnelUrl -OriginUsed $selectedOrigin -IsActive $true
    } catch {
        Write-Host ""
        Write-Host "ADVERTENCIA registrando en Supabase: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host "Asegurate de haber ejecutado el SQL de costos_sip_tunnel en Supabase." -ForegroundColor Yellow
        throw
    }

    Write-Host ""
    Write-Host "==============================================================" -ForegroundColor Green
    Write-Host "  LISTO! SIP EN VIVO ACTIVO PARA TODO EL EQUIPO EN VERCEL" -ForegroundColor Green
    Write-Host "==============================================================" -ForegroundColor Green
    Write-Host "  Operador activo : $OperatorName"
    Write-Host "  Origen SIP      : $selectedOrigin"
    Write-Host "  Tunel activo    : $tunnelUrl"
    Write-Host ""
    Write-Host "  Deja esta ventana minimizada mientras usen timaca-costos.vercel.app." -ForegroundColor Cyan
    Write-Host "  Pulsa Ctrl+C o cierra esta ventana para desconectar el tunel." -ForegroundColor Gray
    Write-Host ""

    while (-not $proc.HasExited) {
        Start-Sleep -Seconds 25
        if ($proc.HasExited) { break }
        try {
            Send-SupabaseTunnelStatus -TunnelUrl $tunnelUrl -OriginUsed $selectedOrigin -IsActive $true
            $stamp = (Get-Date).ToString("HH:mm:ss")
            Write-Host "[$stamp] Latido enviado - Tunel SIP activo ($OperatorName)" -ForegroundColor DarkGreen
        } catch {
            $stamp = (Get-Date).ToString("HH:mm:ss")
            Write-Host "[$stamp] Reintentando latido Supabase: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    }
} finally {
    Write-Host ""
    Write-Host "Cerrando tunel SIP..." -ForegroundColor Yellow
    if ($tunnelUrl) {
        try {
            Send-SupabaseTunnelStatus -TunnelUrl $tunnelUrl -OriginUsed $selectedOrigin -IsActive $false
            Write-Host "Tunel marcado como desconectado en Vercel/Supabase." -ForegroundColor Gray
        } catch {}
    }
    if ($proc -and -not $proc.HasExited) {
        Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    }
}
