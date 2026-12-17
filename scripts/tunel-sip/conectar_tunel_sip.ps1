param(
    [string]$OperatorName = "TIMACA Costos",
    [string]$SlotId = "",
    [string]$SipOrigin = ""
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$SupabaseUrl = "https://apwohxxbenrizyuibmst.supabase.co"
$SupabaseKey = "sb_publishable_rYUYypBWwijf6TI_bkjf6g_xAbfvx_k"
$SupabaseTargets = @(
    @{ Url = $SupabaseUrl; Key = $SupabaseKey }
)
$envLocalPath = Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) ".env.local"
if (Test-Path $envLocalPath) {
    $envLines = Get-Content $envLocalPath -ErrorAction SilentlyContinue
    $envUrl = ($envLines | Where-Object { $_ -match '^VITE_SUPABASE_URL=' } | Select-Object -First 1) -replace '^VITE_SUPABASE_URL=', ''
    $envKey = ($envLines | Where-Object { $_ -match '^VITE_SUPABASE_ANON_KEY=' } | Select-Object -First 1) -replace '^VITE_SUPABASE_ANON_KEY=', ''
    if (-not [string]::IsNullOrWhiteSpace($envUrl) -and -not [string]::IsNullOrWhiteSpace($envKey)) {
        $cleanUrl = $envUrl.Trim().TrimEnd('/')
        if ($cleanUrl -ne $SupabaseUrl) {
            $SupabaseTargets += @{ Url = $cleanUrl; Key = $envKey.Trim() }
        }
    }
}
$CloudflaredDownloadUrl = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
$RelayPort = 18923

$MachineName = $env:COMPUTERNAME
if ([string]::IsNullOrWhiteSpace($SlotId)) {
    $SlotId = ($MachineName -replace '[^a-zA-Z0-9_-]', '-').ToLower()
}
$SlotId = $SlotId.ToLower()

Write-Host ""
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "  TIMACA COSTOS - CONECTOR EN VIVO A SIP (AUTO-TUNEL)" -ForegroundColor Cyan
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

function Find-Or-Download-Cloudflared {
    $localExe = Join-Path $PSScriptRoot "cloudflared.exe"
    if (Test-Path $localExe) { return $localExe }
    $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    Write-Host "      Descargando cloudflared.exe (~55 MB)..." -ForegroundColor Yellow
    try {
        Invoke-WebRequest -Uri $CloudflaredDownloadUrl -OutFile $localExe -UseBasicParsing -TimeoutSec 45
        if (Test-Path $localExe) { return $localExe }
    } catch {}
    return $null
}

function Start-LocalSipRelay {
    param(
        [int]$ListenPort,
        [string]$TargetOrigin
    )
    if (-not ("TimacaSipRelay" -as [type])) {
        Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;

public class TimacaSipRelay {
    private TcpListener _listener;
    private string _origin;
    private volatile bool _running;

    public TimacaSipRelay(int port, string origin) {
        _origin = origin.TrimEnd('/');
        _listener = new TcpListener(IPAddress.Loopback, port);
    }

    public void Start() {
        _running = true;
        _listener.Start();
        Thread t = new Thread(AcceptLoop);
        t.IsBackground = true;
        t.Start();
    }

    private void AcceptLoop() {
        while (_running) {
            try {
                TcpClient client = _listener.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(HandleClient, client);
            } catch {
                break;
            }
        }
    }

    private static int FindHeaderEnd(byte[] buf, int len) {
        for (int i = 0; i <= len - 4; i++) {
            if (buf[i] == 13 && buf[i + 1] == 10 && buf[i + 2] == 13 && buf[i + 3] == 10) {
                return i;
            }
        }
        return -1;
    }

    private void HandleClient(object state) {
        TcpClient client = (TcpClient)state;
        try {
            client.ReceiveTimeout = 20000;
            client.SendTimeout = 35000;
            using (NetworkStream ns = client.GetStream()) {
                MemoryStream headerBuf = new MemoryStream();
                byte[] tmp = new byte[4096];
                int hdrEnd = -1;
                while (hdrEnd < 0) {
                    int n = ns.Read(tmp, 0, tmp.Length);
                    if (n <= 0) return;
                    headerBuf.Write(tmp, 0, n);
                    byte[] arr = headerBuf.ToArray();
                    hdrEnd = FindHeaderEnd(arr, arr.Length);
                    if (arr.Length > 65536) return;
                }

                byte[] allBytes = headerBuf.ToArray();
                string headerText = Encoding.ASCII.GetString(allBytes, 0, hdrEnd);
                string[] lines = headerText.Split(new string[] { "\r\n" }, StringSplitOptions.None);
                if (lines.Length == 0) return;

                string[] reqParts = lines[0].Split(' ');
                if (reqParts.Length < 2) return;
                string method = reqParts[0].ToUpperInvariant();
                string rawTarget = reqParts[1];

                var reqHeaders = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                int contentLength = 0;
                for (int i = 1; i < lines.Length; i++) {
                    int colon = lines[i].IndexOf(':');
                    if (colon > 0) {
                        string k = lines[i].Substring(0, colon).Trim();
                        string v = lines[i].Substring(colon + 1).Trim();
                        reqHeaders[k] = v;
                        if (k.Equals("Content-Length", StringComparison.OrdinalIgnoreCase)) {
                            int.TryParse(v, out contentLength);
                        }
                    }
                }

                int alreadyBody = allBytes.Length - (hdrEnd + 4);
                byte[] bodyBytes = new byte[Math.Max(0, contentLength)];
                if (contentLength > 0) {
                    int copied = Math.Min(alreadyBody, contentLength);
                    if (copied > 0) Buffer.BlockCopy(allBytes, hdrEnd + 4, bodyBytes, 0, copied);
                    while (copied < contentLength) {
                        int n = ns.Read(bodyBytes, copied, contentLength - copied);
                        if (n <= 0) break;
                        copied += n;
                    }
                }

                HttpWebRequest hreq = (HttpWebRequest)WebRequest.Create(_origin + rawTarget);
                hreq.Method = method;
                hreq.Host = "sip.timaca.com";
                hreq.AllowAutoRedirect = false;
                hreq.Timeout = 35000;
                hreq.ReadWriteTimeout = 35000;
                hreq.ServicePoint.Expect100Continue = false;

                string val;
                if (reqHeaders.TryGetValue("Content-Type", out val)) hreq.ContentType = val;
                if (reqHeaders.TryGetValue("Accept", out val)) hreq.Accept = val;
                if (reqHeaders.TryGetValue("Cookie", out val)) hreq.Headers["Cookie"] = val;

                if (contentLength > 0 && method != "GET" && method != "HEAD") {
                    hreq.ContentLength = contentLength;
                    using (Stream rs = hreq.GetRequestStream()) {
                        rs.Write(bodyBytes, 0, contentLength);
                    }
                }

                HttpWebResponse hresp = null;
                try {
                    hresp = (HttpWebResponse)hreq.GetResponse();
                } catch (WebException we) {
                    hresp = we.Response as HttpWebResponse;
                }

                if (hresp == null) {
                    byte[] errResp = Encoding.ASCII.GetBytes("HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                    ns.Write(errResp, 0, errResp.Length);
                    return;
                }

                using (hresp)
                using (MemoryStream oms = new MemoryStream()) {
                    using (Stream rstream = hresp.GetResponseStream()) {
                        if (rstream != null) rstream.CopyTo(oms);
                    }
                    byte[] outBody = oms.ToArray();
                    StringBuilder sb = new StringBuilder();
                    sb.AppendFormat("HTTP/1.1 {0} {1}\r\n", (int)hresp.StatusCode, hresp.StatusDescription);
                    if (!string.IsNullOrEmpty(hresp.ContentType)) {
                        sb.AppendFormat("Content-Type: {0}\r\n", hresp.ContentType);
                    }
                    string[] cookies = hresp.Headers.GetValues("Set-Cookie");
                    if (cookies != null) {
                        foreach (string c in cookies) {
                            sb.AppendFormat("Set-Cookie: {0}\r\n", c);
                        }
                    }
                    sb.AppendFormat("Content-Length: {0}\r\n", outBody.Length);
                    sb.Append("Connection: close\r\n\r\n");
                    byte[] headOut = Encoding.ASCII.GetBytes(sb.ToString());
                    ns.Write(headOut, 0, headOut.Length);
                    if (outBody.Length > 0) ns.Write(outBody, 0, outBody.Length);
                    ns.Flush();
                }
            }
        } catch {
        } finally {
            try { client.Close(); } catch {}
        }
    }

    public void Stop() {
        _running = false;
        try { _listener.Stop(); } catch {}
    }
}
"@
    }
    $relay = New-Object TimacaSipRelay($ListenPort, $TargetOrigin)
    $relay.Start()
    return $relay
}

function Stop-LocalSipRelay {
    param($RelayObj)
    if ($RelayObj) {
        try { $RelayObj.Stop() } catch {}
    }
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
    $okCount = 0
    $lastErr = $null
    foreach ($tgt in $SupabaseTargets) {
        try {
            $headers = @{
                "apikey"        = $tgt.Key
                "Authorization" = "Bearer $($tgt.Key)"
                "Content-Type"  = "application/json"
                "Prefer"        = "resolution=merge-duplicates,return=minimal"
            }
            $endpoint = "$($tgt.Url)/rest/v1/costos_sip_tunnel?on_conflict=id"
            Invoke-RestMethod -Uri $endpoint -Method Post -Headers $headers -Body $jsonBody -TimeoutSec 10 | Out-Null
            $okCount++
        } catch {
            $lastErr = $_
        }
    }
    if ($okCount -eq 0 -and $lastErr) {
        throw $lastErr
    }
}

function Wait-TunnelReachable {
    param(
        [string]$Url,
        [int]$MaxSeconds = 18
    )
    $deadline = (Get-Date).AddSeconds($MaxSeconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-WebRequest -Uri "$Url/" -TimeoutSec 4 -UseBasicParsing
            if ([int]$r.StatusCode -ge 200 -and [int]$r.StatusCode -lt 500) {
                Start-Sleep -Seconds 2
                return $true
            }
        } catch [System.Net.WebException] {
            if ($_.Exception.Response) {
                $code = [int]$_.Exception.Response.StatusCode
                if ($code -ge 200 -and $code -lt 500) {
                    Start-Sleep -Seconds 2
                    return $true
                }
            }
        } catch {}
        Start-Sleep -Milliseconds 1200
    }
    return $false
}

function Start-CloudflareTunnel {
    param([string]$Origin)
    $cfExe = Find-Or-Download-Cloudflared
    if (-not $cfExe) { return $null }

    $logOut = Join-Path $PSScriptRoot "tunnel_stdout.log"
    $logErr = Join-Path $PSScriptRoot "tunnel_stderr.log"
    if (Test-Path $logOut) { Remove-Item $logOut -Force -ErrorAction SilentlyContinue }
    if (Test-Path $logErr) { Remove-Item $logErr -Force -ErrorAction SilentlyContinue }

    $cfArgs = @("tunnel", "--url", $Origin, "--http-host-header", "sip.timaca.com", "--no-autoupdate")
    $proc = Start-Process -FilePath $cfExe -ArgumentList $cfArgs -NoNewWindow -PassThru -RedirectStandardOutput $logOut -RedirectStandardError $logErr

    $deadline = (Get-Date).AddSeconds(22)
    while ((Get-Date) -lt $deadline) {
        if ($proc.HasExited) { return $null }
        foreach ($lf in @($logErr, $logOut)) {
            if (Test-Path $lf) {
                $txt = Get-Content $lf -Raw -ErrorAction SilentlyContinue
                if ($txt -match '(https://[a-z0-9-]+\.trycloudflare\.com)') {
                    $cfUrl = $Matches[1]
                    Write-Host "      Esperando propagacion Cloudflare DNS/TLS..." -ForegroundColor DarkGray
                    $null = Wait-TunnelReachable -Url $cfUrl -MaxSeconds 18
                    return @{ Process = $proc; Url = $cfUrl; Kind = "Cloudflare Tunnel" }
                }
                if ($txt -match '429|Tunnelstore request failed|failed to request quick Tunnel') {
                    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
                    return $null
                }
            }
        }
        Start-Sleep -Milliseconds 500
    }
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    return $null
}

function Start-SshFallbackTunnel {
    param([int]$LocalPort)
    $sshCmd = Get-Command ssh -ErrorAction SilentlyContinue
    if (-not $sshCmd) { return $null }

    $logOut = Join-Path $PSScriptRoot "ssh_stdout.log"
    $logErr = Join-Path $PSScriptRoot "ssh_stderr.log"
    if (Test-Path $logOut) { Remove-Item $logOut -Force -ErrorAction SilentlyContinue }
    if (Test-Path $logErr) { Remove-Item $logErr -Force -ErrorAction SilentlyContinue }

    $sshArgs = @(
        "-o", "StrictHostKeyChecking=no",
        "-o", "UserKnownHostsFile=NUL",
        "-o", "ExitOnForwardFailure=yes",
        "-o", "BatchMode=yes",
        "-R", "80:127.0.0.1:$LocalPort",
        "nokey@localhost.run"
    )
    $proc = Start-Process -FilePath $sshCmd.Source -ArgumentList $sshArgs -NoNewWindow -PassThru -RedirectStandardOutput $logOut -RedirectStandardError $logErr

    $deadline = (Get-Date).AddSeconds(18)
    while ((Get-Date) -lt $deadline) {
        if ($proc.HasExited) { return $null }
        foreach ($lf in @($logOut, $logErr)) {
            if (Test-Path $lf) {
                $txt = Get-Content $lf -Raw -ErrorAction SilentlyContinue
                if ($txt -match '(https://[a-z0-9.-]+\.lhr\.life)') {
                    Start-Sleep -Seconds 3
                    return @{ Process = $proc; Url = $Matches[1]; Kind = "SSH Tunel Seguro (localhost.run)" }
                }
            }
        }
        Start-Sleep -Milliseconds 400
    }
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    return $null
}

# 1. Detectar acceso a SIP desde esta PC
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

$relayObj = $null
$activeTunnel = $null

try {
    while ($true) {
        Write-Host "[2/3] Abriendo tunel seguro hacia $selectedOrigin ..." -ForegroundColor Yellow
        $activeTunnel = Start-CloudflareTunnel -Origin $selectedOrigin

        if (-not $activeTunnel) {
            Write-Host "      Cloudflare limitado temporalmente en esta red; activando tunel SSH directo..." -ForegroundColor Cyan
            if (-not $relayObj) {
                $relayObj = Start-LocalSipRelay -ListenPort $RelayPort -TargetOrigin $selectedOrigin
                Start-Sleep -Milliseconds 400
            }
            $activeTunnel = Start-SshFallbackTunnel -LocalPort $RelayPort
        }

        if (-not $activeTunnel) {
            Write-Host "Reintentando conexion del tunel en 5 segundos..." -ForegroundColor Yellow
            Start-Sleep -Seconds 5
            continue
        }

        Write-Host "      Modo       : $($activeTunnel.Kind)" -ForegroundColor Green
        Write-Host "      URL activa : $($activeTunnel.Url)" -ForegroundColor Green
        Write-Host "[3/3] Registrando tunel en Supabase para timaca-costos.vercel.app ..." -ForegroundColor Yellow

        try {
            Send-SupabaseTunnelStatus -TunnelUrl $activeTunnel.Url -OriginUsed $selectedOrigin -IsActive $true
        } catch {
            Write-Host ""
            Write-Host "ERROR registrando en Supabase: $($_.Exception.Message)" -ForegroundColor Red
            Write-Host "Verifica que ya hayas ejecutado el SQL de costos_sip_tunnel en Supabase." -ForegroundColor Yellow
            throw
        }

        Write-Host ""
        Write-Host "==============================================================" -ForegroundColor Green
        Write-Host "  LISTO! SIP EN VIVO ACTIVO PARA TODO EL EQUIPO EN VERCEL" -ForegroundColor Green
        Write-Host "==============================================================" -ForegroundColor Green
        Write-Host "  Operador activo : $OperatorName"
        Write-Host "  Origen SIP      : $selectedOrigin"
        Write-Host "  Tunel activo    : $($activeTunnel.Url)"
        Write-Host ""
        Write-Host "  Deja esta ventana minimizada mientras usen timaca-costos.vercel.app." -ForegroundColor Cyan
        Write-Host "  Pulsa Ctrl+C o cierra esta ventana para desconectar el tunel." -ForegroundColor Gray
        Write-Host ""

        $proc = $activeTunnel.Process
        while (-not $proc.HasExited) {
            Start-Sleep -Seconds 25
            if ($proc.HasExited) { break }
            try {
                Send-SupabaseTunnelStatus -TunnelUrl $activeTunnel.Url -OriginUsed $selectedOrigin -IsActive $true
                $stamp = (Get-Date).ToString("HH:mm:ss")
                Write-Host "[$stamp] Latido enviado - Tunel SIP activo ($OperatorName)" -ForegroundColor DarkGreen
            } catch {
                $stamp = (Get-Date).ToString("HH:mm:ss")
                Write-Host "[$stamp] Reintentando latido Supabase: $($_.Exception.Message)" -ForegroundColor Yellow
            }
        }

        Write-Host "El tunel se reinicio; reconectando automaticamente..." -ForegroundColor Yellow
        $activeTunnel = $null
    }
} finally {
    Write-Host ""
    Write-Host "Cerrando tunel SIP..." -ForegroundColor Yellow
    if ($activeTunnel -and $activeTunnel.Url) {
        try {
            Send-SupabaseTunnelStatus -TunnelUrl $activeTunnel.Url -OriginUsed $selectedOrigin -IsActive $false
            Write-Host "Tunel marcado como desconectado en Vercel/Supabase." -ForegroundColor Gray
        } catch {}
    }
    if ($activeTunnel -and $activeTunnel.Process -and -not $activeTunnel.Process.HasExited) {
        Stop-Process -Id $activeTunnel.Process.Id -Force -ErrorAction SilentlyContinue
    }
    Stop-LocalSipRelay -RelayObj $relayObj
}
